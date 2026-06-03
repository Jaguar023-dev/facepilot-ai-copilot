// Server-only Meta Graph API helpers.
// Credentials are sourced primarily from environment variables (META_APP_ID,
// META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN, META_GRAPH_VERSION). A workspace
// row in `integration_credentials` may override these for multi-tenant setups.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface MetaCreds {
  workspace_id: string;
  meta_app_id: string;
  meta_app_secret: string;
  meta_webhook_verify_token: string | null;
  meta_redirect_uri: string | null;
  meta_graph_version: string;
}

// Normalize a Graph API version to Meta's expected lowercase form, e.g. "V21" -> "v21.0".
function normalizeGraphVersion(v: string | null | undefined): string {
  if (!v) return "v21.0";
  let s = v.trim().toLowerCase();
  if (!s.startsWith("v")) s = `v${s}`;
  // Strip any leading "v" repeats and ensure a dot version like v21.0
  s = s.replace(/^v+/, "v");
  if (!/^v\d+(\.\d+)?$/.test(s)) return "v21.0";
  if (!s.includes(".")) s = `${s}.0`;
  return s;
}

function envCreds(workspaceId: string, redirectUri: string | null = null): MetaCreds | null {
  const id = process.env.META_APP_ID;
  const secret = process.env.META_APP_SECRET;
  if (!id || !secret) return null;
  return {
    workspace_id: workspaceId,
    meta_app_id: id,
    meta_app_secret: secret,
    meta_webhook_verify_token: process.env.META_WEBHOOK_VERIFY_TOKEN ?? null,
    meta_redirect_uri: redirectUri,
    meta_graph_version: normalizeGraphVersion(process.env.META_GRAPH_VERSION),
  };
}

export async function getMetaCredsForWorkspace(workspaceId: string): Promise<MetaCreds | null> {
  // Per-workspace DB override (optional).
  const { data } = await supabaseAdmin
    .from("integration_credentials")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("provider", "meta")
    .maybeSingle();

  if (data?.meta_app_id && data.meta_app_secret) {
    return {
      workspace_id: workspaceId,
      meta_app_id: data.meta_app_id,
      meta_app_secret: data.meta_app_secret,
      meta_webhook_verify_token: data.meta_webhook_verify_token ?? process.env.META_WEBHOOK_VERIFY_TOKEN ?? null,
      meta_redirect_uri: data.meta_redirect_uri,
      meta_graph_version: normalizeGraphVersion(data.meta_graph_version ?? process.env.META_GRAPH_VERSION),
    };
  }

  // Fallback to platform-wide env credentials.
  return envCreds(workspaceId, data?.meta_redirect_uri ?? null);
}

// Find creds matching a webhook verify token. Checks env first, then DB rows.
export async function findCredsByVerifyToken(token: string): Promise<MetaCreds | null> {
  if (token && process.env.META_WEBHOOK_VERIFY_TOKEN === token) {
    return envCreds("", null);
  }
  const { data } = await supabaseAdmin
    .from("integration_credentials")
    .select("*")
    .eq("provider", "meta")
    .eq("meta_webhook_verify_token", token)
    .maybeSingle();
  if (!data?.meta_app_id || !data.meta_app_secret) return null;
  return {
    workspace_id: data.workspace_id,
    meta_app_id: data.meta_app_id,
    meta_app_secret: data.meta_app_secret,
    meta_webhook_verify_token: data.meta_webhook_verify_token,
    meta_redirect_uri: data.meta_redirect_uri,
    meta_graph_version: normalizeGraphVersion(data.meta_graph_version),
  };
}

// Return every app secret that could have signed a webhook (env + all DB rows).
export async function getAllMetaAppSecrets(): Promise<string[]> {
  const out: string[] = [];
  if (process.env.META_APP_SECRET) out.push(process.env.META_APP_SECRET);
  const { data } = await supabaseAdmin
    .from("integration_credentials")
    .select("meta_app_secret")
    .eq("provider", "meta");
  for (const row of data ?? []) {
    if (row.meta_app_secret && !out.includes(row.meta_app_secret)) out.push(row.meta_app_secret);
  }
  return out;
}

// Minimal scopes requested at initial login — only user-identity permissions
// that Meta grants without per-Page consent.
export const META_LOGIN_SCOPES = ["public_profile", "email"];

// Page / Business management scopes — requested on-demand after initial login,
// when the user explicitly chooses to connect a Page.
export const META_PAGE_SCOPES = [
  "business_management",
  "pages_manage_engagement",
  "pages_manage_metadata",
  "pages_manage_posts",
  "pages_messaging",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_show_list",
  "pages_utility_messaging",
  "read_audience_network_insights",
  "read_insights",
];

// Backwards-compat export (used by oauth/start route).
export const META_SCOPES = META_LOGIN_SCOPES;

export function graphUrl(version: string, path: string) {
  return `https://graph.facebook.com/${version}${path.startsWith("/") ? path : `/${path}`}`;
}

// Facebook Graph API requires appsecret_proof on server-side calls.
// proof = HMAC-SHA256(access_token, app_secret) hex-encoded.
export async function appsecretProof(accessToken: string, appSecret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(accessToken));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function readErrorBody(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 1500);
  } catch {
    return "<no body>";
  }
}

export async function exchangeCodeForToken(creds: MetaCreds, code: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/oauth/access_token"));
  url.searchParams.set("client_id", creds.meta_app_id);
  url.searchParams.set("client_secret", creds.meta_app_secret);
  url.searchParams.set("redirect_uri", creds.meta_redirect_uri ?? "");
  url.searchParams.set("code", code);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Token exchange failed (${res.status}): ${await readErrorBody(res)}`);
  return (await res.json()) as { access_token: string; expires_in?: number; token_type?: string };
}

export async function exchangeForLongLivedToken(creds: MetaCreds, shortToken: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/oauth/access_token"));
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", creds.meta_app_id);
  url.searchParams.set("client_secret", creds.meta_app_secret);
  url.searchParams.set("fb_exchange_token", shortToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Long-lived exchange failed (${res.status}): ${await readErrorBody(res)}`);
  return (await res.json()) as { access_token: string; expires_in?: number };
}

export async function fetchMe(creds: MetaCreds, accessToken: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/me"));
  url.searchParams.set("fields", "id,name");
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`/me failed (${res.status}): ${await readErrorBody(res)}`);
  return (await res.json()) as { id: string; name?: string; email?: string };
}

export interface FbPage {
  id: string;
  name: string;
  access_token: string;
  category?: string;
  followers_count?: number;
  picture?: { data?: { url?: string } };
}

export async function fetchManagedPages(creds: MetaCreds, userToken: string): Promise<FbPage[]> {
  const url = new URL(graphUrl(creds.meta_graph_version, "/me/accounts"));
  url.searchParams.set(
    "fields",
    "id,name,access_token,category,followers_count,picture{url}",
  );
  url.searchParams.set("access_token", userToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`/me/accounts failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { data: FbPage[] };
  return json.data ?? [];
}

export async function publishPagePost(
  creds: MetaCreds,
  pageId: string,
  pageToken: string,
  message: string,
) {
  const url = graphUrl(creds.meta_graph_version, `/${pageId}/feed`);
  const body = new URLSearchParams({ message, access_token: pageToken });
  const res = await fetch(url, { method: "POST", body });
  if (!res.ok) throw new Error(`Publish failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { id: string };
}

export async function fetchRecentPagePosts(
  creds: MetaCreds,
  pageId: string,
  pageToken: string,
  limit = 25,
) {
  const url = new URL(graphUrl(creds.meta_graph_version, `/${pageId}/posts`));
  url.searchParams.set("fields", "id,message,created_time,permalink_url");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Fetch posts failed: ${res.status}`);
  const json = (await res.json()) as { data: Array<{ id: string; message?: string; created_time: string }> };
  return json.data ?? [];
}

export interface PageInsightMetric {
  name: string;
  period: string;
  values: Array<{ value: number | Record<string, number>; end_time?: string }>;
  title?: string;
  description?: string;
}

export async function fetchPageInsights(
  creds: MetaCreds,
  pageId: string,
  pageToken: string,
  metrics: string[] = [
    "page_impressions",
    "page_post_engagements",
    "page_fans",
    "page_views_total",
  ],
  period: "day" | "week" | "days_28" = "day",
): Promise<PageInsightMetric[]> {
  const url = new URL(graphUrl(creds.meta_graph_version, `/${pageId}/insights`));
  url.searchParams.set("metric", metrics.join(","));
  url.searchParams.set("period", period);
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url.toString());
  if (!res.ok) {
    // Don't throw — Page Insights requires app review approval; just return [].
    return [];
  }
  const json = (await res.json()) as { data?: PageInsightMetric[] };
  return json.data ?? [];
}

// Reply to a Facebook comment (creates a child comment on the same post).
export async function replyToFbComment(
  creds: MetaCreds,
  fbCommentId: string,
  pageToken: string,
  message: string,
) {
  const url = graphUrl(creds.meta_graph_version, `/${fbCommentId}/comments`);
  const body = new URLSearchParams({ message, access_token: pageToken });
  const res = await fetch(url, { method: "POST", body });
  if (!res.ok) throw new Error(`Reply to comment failed: ${res.status} ${await readErrorBody(res)}`);
  return (await res.json()) as { id: string };
}

// Hide/unhide a comment on the Page.
export async function setFbCommentHidden(
  creds: MetaCreds,
  fbCommentId: string,
  pageToken: string,
  hide: boolean,
) {
  const url = graphUrl(creds.meta_graph_version, `/${fbCommentId}`);
  const body = new URLSearchParams({ is_hidden: hide ? "true" : "false", access_token: pageToken });
  const res = await fetch(url, { method: "POST", body });
  if (!res.ok) throw new Error(`Toggle hide failed: ${res.status} ${await readErrorBody(res)}`);
  return (await res.json()) as { success?: boolean };
}

// Delete a comment on the Page.
export async function deleteFbComment(
  creds: MetaCreds,
  fbCommentId: string,
  pageToken: string,
) {
  const url = graphUrl(creds.meta_graph_version, `/${fbCommentId}?access_token=${encodeURIComponent(pageToken)}`);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`Delete comment failed: ${res.status} ${await readErrorBody(res)}`);
  return (await res.json()) as { success?: boolean };
}

// Send a Messenger message from a Page to a user (PSID).
// messaging_type RESPONSE is valid inside the 24-hour standard messaging window.
export async function sendPageMessage(
  creds: MetaCreds,
  pageToken: string,
  recipientPsid: string,
  text: string,
  messagingType: "RESPONSE" | "UPDATE" | "MESSAGE_TAG" = "RESPONSE",
  tag?: string,
) {
  const url = graphUrl(creds.meta_graph_version, `/me/messages`);
  const payload: Record<string, unknown> = {
    recipient: { id: recipientPsid },
    message: { text },
    messaging_type: messagingType,
  };
  if (messagingType === "MESSAGE_TAG" && tag) payload.tag = tag;
  const res = await fetch(`${url}?access_token=${encodeURIComponent(pageToken)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Send message failed: ${res.status} ${await readErrorBody(res)}`);
  return (await res.json()) as { message_id?: string; recipient_id?: string };
}

