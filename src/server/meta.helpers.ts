// Server-only Meta Graph API helpers.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface MetaCreds {
  workspace_id: string;
  meta_app_id: string;
  meta_app_secret: string;
  meta_webhook_verify_token: string | null;
  meta_redirect_uri: string | null;
  meta_graph_version: string;
}

export async function getMetaCredsForWorkspace(workspaceId: string): Promise<MetaCreds | null> {
  const { data } = await supabaseAdmin
    .from("integration_credentials")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("provider", "meta")
    .maybeSingle();
  if (!data?.meta_app_id || !data.meta_app_secret) return null;
  return {
    workspace_id: workspaceId,
    meta_app_id: data.meta_app_id,
    meta_app_secret: data.meta_app_secret,
    meta_webhook_verify_token: data.meta_webhook_verify_token,
    meta_redirect_uri: data.meta_redirect_uri,
    meta_graph_version: data.meta_graph_version ?? "v21.0",
  };
}

// Find any workspace with Meta creds matching a verify token (used by webhook GET).
export async function findCredsByVerifyToken(token: string): Promise<MetaCreds | null> {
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
    meta_graph_version: data.meta_graph_version ?? "v21.0",
  };
}

export const META_SCOPES = [
  "email",
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "pages_manage_posts",
  "pages_manage_engagement",
  "pages_messaging",
  "read_insights",
];

export function graphUrl(version: string, path: string) {
  return `https://graph.facebook.com/${version}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function exchangeCodeForToken(creds: MetaCreds, code: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/oauth/access_token"));
  url.searchParams.set("client_id", creds.meta_app_id);
  url.searchParams.set("client_secret", creds.meta_app_secret);
  url.searchParams.set("redirect_uri", creds.meta_redirect_uri ?? "");
  url.searchParams.set("code", code);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Token exchange failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { access_token: string; expires_in?: number; token_type?: string };
}

export async function exchangeForLongLivedToken(creds: MetaCreds, shortToken: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/oauth/access_token"));
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", creds.meta_app_id);
  url.searchParams.set("client_secret", creds.meta_app_secret);
  url.searchParams.set("fb_exchange_token", shortToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Long-lived exchange failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { access_token: string; expires_in?: number };
}

export async function fetchMe(creds: MetaCreds, accessToken: string) {
  const url = new URL(graphUrl(creds.meta_graph_version, "/me"));
  url.searchParams.set("fields", "id,name,email");
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`/me failed: ${res.status}`);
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
