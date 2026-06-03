import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// NOTE: Do NOT statically import `@/integrations/supabase/client.server` or
// `./meta.helpers` at the top of this file. This file is reachable from the
// client bundle via route components; the TanStack import-protection plugin
// will fail the production build. Import them dynamically inside each handler
// (and inside the module-level async helpers below).
type ServerDeps = {
  supabaseAdmin: typeof import("@/integrations/supabase/client.server")["supabaseAdmin"];
  helpers: typeof import("@/server/meta.helpers");
};
async function loadServerDeps(): Promise<ServerDeps> {
  const [{ supabaseAdmin }, helpers] = await Promise.all([
    import("@/integrations/supabase/client.server"),
    import("@/server/meta.helpers"),
  ]);
  return { supabaseAdmin, helpers };
}



// Lightweight check for the Settings UI: confirms credentials exist either as
// env vars or as a per-workspace DB override.
export const checkMetaConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin, helpers: { generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    const { data: row } = await supabaseAdmin
      .from("integration_credentials")
      .select("meta_app_id, meta_app_secret, meta_webhook_verify_token")
      .eq("workspace_id", workspaceId)
      .eq("provider", "meta")
      .maybeSingle();

    const dbConfigured = !!(row?.meta_app_id && row?.meta_app_secret);
    const envConfigured = !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
    return {
      configured: dbConfigured || envConfigured,
      hasVerifyToken: !!(row?.meta_webhook_verify_token || process.env.META_WEBHOOK_VERIFY_TOKEN),
      source: dbConfigured ? ("workspace" as const) : envConfigured ? ("env" as const) : ("none" as const),
    };
  });

export const getMetaClientConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { helpers: { getMetaCredsForWorkspace } } = await loadServerDeps();
    const { workspaceId } = await getContext(context.userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds?.meta_app_id) throw new Error("Meta credentials not configured");
    return { appId: creds.meta_app_id };
  });

// Authorization helper: owner of the workspace OR admin role.
async function assertCanEditCreds(userId: string, workspaceId: string) {
  const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const { data: ws } = await supabaseAdmin
    .from("workspaces")
    .select("owner_id")
    .eq("id", workspaceId)
    .maybeSingle();
  if (ws?.owner_id === userId) return;
  const { data: role } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (role) return;
  throw new Error("Only the workspace owner or an admin can edit Meta credentials.");
}

// Return the current per-workspace Meta credentials. Secrets are masked.
export const getMetaCredentials = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    await assertCanEditCreds(userId, workspaceId);

    const { data: row } = await supabaseAdmin
      .from("integration_credentials")
      .select("meta_app_id, meta_app_secret, meta_webhook_verify_token, meta_redirect_uri, meta_graph_version, updated_at")
      .eq("workspace_id", workspaceId)
      .eq("provider", "meta")
      .maybeSingle();

    const mask = (v: string | null | undefined) =>
      v ? `${v.slice(0, 2)}••••${v.slice(-2)}` : "";

    return {
      workspaceId,
      meta_app_id: row?.meta_app_id ?? "",
      meta_app_secret_masked: mask(row?.meta_app_secret),
      has_secret: !!row?.meta_app_secret,
      meta_webhook_verify_token: row?.meta_webhook_verify_token ?? "",
      meta_redirect_uri: row?.meta_redirect_uri ?? "",
      meta_graph_version: row?.meta_graph_version ?? "v21.0",
      updated_at: row?.updated_at ?? null,
    };
  });

// Save / update the per-workspace Meta credentials. Leaving meta_app_secret blank
// keeps the existing value (useful when the form shows it masked).
export const saveMetaCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        meta_app_id: z.string().min(1).max(64),
        meta_app_secret: z.string().max(128).optional().default(""),
        meta_webhook_verify_token: z.string().max(128).optional().default(""),
        meta_redirect_uri: z.string().url().max(512).optional().or(z.literal("")).default(""),
        meta_graph_version: z.string().regex(/^v\d+(\.\d+)?$/).optional().default("v21.0"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    await assertCanEditCreds(userId, workspaceId);

    const { data: existing } = await supabaseAdmin
      .from("integration_credentials")
      .select("id, meta_app_secret")
      .eq("workspace_id", workspaceId)
      .eq("provider", "meta")
      .maybeSingle();

    const incomingSecret = (data.meta_app_secret ?? "").trim();
    const secretToStore = incomingSecret
      ? incomingSecret
      : existing?.meta_app_secret ?? null;

    if (!secretToStore) {
      throw new Error("App Secret is required the first time you save credentials.");
    }

    const payload = {
      workspace_id: workspaceId,
      provider: "meta",
      meta_app_id: (data.meta_app_id ?? "").trim(),
      meta_app_secret: secretToStore,
      meta_webhook_verify_token: (data.meta_webhook_verify_token ?? "").trim() || null,
      meta_redirect_uri: (data.meta_redirect_uri ?? "").trim() || null,
      meta_graph_version: (data.meta_graph_version ?? "").trim() || "v21.0",
      configured_by: userId,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      const { error } = await supabaseAdmin
        .from("integration_credentials")
        .update(payload)
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("integration_credentials")
        .insert(payload);
      if (error) throw new Error(error.message);
    }

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      event_type: "meta_credentials_updated",
      description: "Updated Meta API credentials for the workspace",
      metadata: { workspace_id: workspaceId },
    });

    return { ok: true };
  });

// Remove the workspace override and fall back to env credentials.
export const clearMetaCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    await assertCanEditCreds(userId, workspaceId);
    const { error } = await supabaseAdmin
      .from("integration_credentials")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("provider", "meta");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Resolve the user's primary workspace + active FB connection. Auto-creates a workspace if missing.
async function getContext(userId: string) {
  const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    let { data: ws } = await supabaseAdmin
    .from("workspaces")
    .select("id")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!ws) {
    const { data: created, error } = await supabaseAdmin
      .from("workspaces")
      .insert({ name: "My Workspace", owner_id: userId })
      .select("id")
      .single();
    if (error || !created) throw new Error(`Could not create workspace: ${error?.message ?? "unknown"}`);
    ws = created;
  }
  const { data: conn } = await supabaseAdmin
    .from("facebook_connections")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { workspaceId: ws.id, connection: conn };
}

// Re-sync managed Pages from Facebook.
export const syncFacebookPages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId, connection } = await getContext(userId);
    if (!connection) throw new Error("Connect Facebook first");
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    const pages = await fetchManagedPages(creds, connection.access_token);
    let synced = 0;
    for (const p of pages) {
      const { data: existing } = await supabaseAdmin
        .from("pages")
        .select("id")
        .eq("user_id", userId)
        .eq("fb_page_id", p.id)
        .maybeSingle();
      const payload = {
        user_id: userId,
        workspace_id: workspaceId,
        connection_id: connection.id,
        fb_page_id: p.id,
        name: p.name,
        category: p.category ?? null,
        follower_count: p.followers_count ?? 0,
        picture_url: p.picture?.data?.url ?? null,
        page_access_token: p.access_token,
      };
      if (existing) {
        await supabaseAdmin.from("pages").update(payload).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("pages").insert(payload);
      }
      synced++;
    }
    return { synced };
  });

// Publish an approved/draft post to Facebook.
export const publishPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ postId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;

    const { data: post } = await supabaseAdmin
      .from("posts")
      .select("*")
      .eq("id", data.postId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!post) throw new Error("Post not found");

    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("id, fb_page_id")
      .eq("id", post.page_id)
      .maybeSingle();
    if (!page?.fb_page_id) throw new Error("Page not connected");

    const image = await generateCaptionImage(post.content);
    let imageDataUrl: string | null = null;
    if (image) {
      const bytes = new Uint8Array(await image.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      imageDataUrl = `data:${image.type || "image/png"};base64,${btoa(binary)}`;
    }

    return {
      success: true,
      fbPageId: page.fb_page_id,
      message: post.content,
      imageDataUrl,
    };
  });

export const confirmPublishedPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ postId: z.string().uuid(), fbPostId: z.string().min(1).max(256) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await loadServerDeps();
    const userId = context.userId;

    const { data: post } = await supabaseAdmin
      .from("posts")
      .select("id, page_id")
      .eq("id", data.postId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!post) throw new Error("Post not found");

    await supabaseAdmin
      .from("posts")
      .update({
        status: "published",
        fb_post_id: data.fbPostId,
        published_at: new Date().toISOString(),
      })
      .eq("id", post.id);

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      page_id: post.page_id,
      event_type: "post_published",
      description: "Published post to Facebook",
      metadata: { fb_post_id: data.fbPostId },
    });

    return { success: true, fbPostId: data.fbPostId };
  });

// Brand-voice scanner: pulls recent Page posts and asks AI to analyze tone, themes, audience.
export const scanBrandVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("*")
      .eq("id", data.pageId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!page?.page_access_token) throw new Error("Page not connected");

    const recent = await fetchRecentPagePosts(creds, page.fb_page_id, page.page_access_token, 25);
    const sample = recent
      .map((p) => p.message)
      .filter(Boolean)
      .slice(0, 25)
      .join("\n---\n");

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("AI gateway not configured");

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You analyze a Facebook Page's brand voice. Respond as JSON with keys: tone (string), top_themes (string[]), audience_profile (object with age_range, interests[], values[]), brand_voice (object with adjectives[], do[], dont[]), language (BCP47), summary (string). Be concise.",
          },
          {
            role: "user",
            content: `Page name: ${page.name}\nCategory: ${page.category ?? "n/a"}\n\nRecent posts:\n${sample || "(no recent posts)"}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!aiRes.ok) {
      const t = await aiRes.text();
      throw new Error(`AI scan failed (${aiRes.status}): ${t.slice(0, 200)}`);
    }
    const aiJson = await aiRes.json();
    const raw = aiJson.choices?.[0]?.message?.content ?? "{}";
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { summary: raw };
    }

    const { data: existing } = await supabaseAdmin
      .from("page_intelligence")
      .select("id")
      .eq("page_id", page.id)
      .maybeSingle();

    const upsert = {
      page_id: page.id,
      tone: (parsed.tone as string) ?? null,
      top_themes: (parsed.top_themes as string[]) ?? null,
      audience_profile: (parsed.audience_profile ?? {}) as never,
      brand_voice: (parsed.brand_voice ?? {}) as never,
      last_scanned_at: new Date().toISOString(),
      scan_status: "complete",
    };
    if (existing) {
      await supabaseAdmin.from("page_intelligence").update(upsert).eq("id", existing.id);
    } else {
      await supabaseAdmin.from("page_intelligence").insert(upsert);
    }

    return { ok: true, summary: parsed.summary ?? null };
  });

// Triage: classify a comment or message and propose a reply.
export const triageItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        kind: z.enum(["comment", "message"]),
        id: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("AI gateway not configured");

    const table = data.kind === "comment" ? "comments" : "messages";
    const { data: row } = await supabaseAdmin.from(table).select("*").eq("id", data.id).maybeSingle();
    if (!row) throw new Error("Not found");

    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("name, user_id")
      .eq("id", row.page_id)
      .maybeSingle();
    if (!page || page.user_id !== userId) throw new Error("Forbidden");

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You triage Facebook Page interactions. Reply as JSON with keys: sentiment (positive|neutral|negative|mixed), intent (string short label), urgency (low|normal|high), risk (low|medium|high), language (BCP47), needs_human (boolean), draft_reply (string, on-brand, polite, in same language as input).",
          },
          {
            role: "user",
            content: `Page: ${page.name}\nKind: ${data.kind}\nText: ${row.content}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!aiRes.ok) throw new Error(`AI triage failed (${aiRes.status})`);
    const aiJson = await aiRes.json();
    const parsed = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}") as {
      sentiment?: string;
      intent?: string;
      urgency?: string;
      risk?: string;
      language?: string;
      needs_human?: boolean;
      draft_reply?: string;
    };

    const allowedSentiments = ["positive", "neutral", "negative", "mixed"];
    const sentiment = allowedSentiments.includes(parsed.sentiment ?? "")
      ? (parsed.sentiment as string)
      : null;

    if (data.kind === "comment") {
      await supabaseAdmin
        .from("comments")
        .update({
          sentiment: sentiment as never,
          intent: parsed.intent ?? null,
          risk_level: (parsed.risk ?? "low") as never,
          language: parsed.language ?? null,
          ai_draft_reply: parsed.draft_reply ?? null,
          ai_confidence: 0.8,
        })
        .eq("id", row.id);
    } else {
      await supabaseAdmin
        .from("messages")
        .update({
          sentiment: sentiment as never,
          intent: parsed.intent ?? null,
          urgency: parsed.urgency ?? "normal",
          language: parsed.language ?? null,
          needs_human: parsed.needs_human ?? false,
        })
        .eq("id", row.id);
    }

    return { ok: true, draft: parsed.draft_reply ?? null, sentiment, intent: parsed.intent ?? null };
  });

// ---------- Reply / moderation actions ----------

async function loadCommentWithPage(userId: string, commentId: string) {
  const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const { data: row } = await supabaseAdmin
    .from("comments")
    .select("*, pages!inner(id, user_id, fb_page_id, page_access_token)")
    .eq("id", commentId)
    .maybeSingle();
  if (!row) throw new Error("Comment not found");
  const page = (row as any).pages;
  if (!page || page.user_id !== userId) throw new Error("Forbidden");
  if (!page.page_access_token) throw new Error("Page not connected");
  if (!row.fb_comment_id) throw new Error("Comment has no Facebook ID yet");
  return { comment: row, page };
}

async function loadMessageWithPage(userId: string, messageId: string) {
  const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const { data: row } = await supabaseAdmin
    .from("messages")
    .select("*, pages!inner(id, user_id, fb_page_id, page_access_token)")
    .eq("id", messageId)
    .maybeSingle();
  if (!row) throw new Error("Message not found");
  const page = (row as any).pages;
  if (!page || page.user_id !== userId) throw new Error("Forbidden");
  if (!page.page_access_token) throw new Error("Page not connected");
  return { message: row, page };
}

export const replyToComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      commentId: z.string().uuid(),
      message: z.string().min(1).max(8000),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { comment, page } = await loadCommentWithPage(userId, data.commentId);
    const { workspaceId } = await getContext(userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    const result = await replyToFbComment(
      creds,
      comment.fb_comment_id as string,
      page.page_access_token,
      data.message,
    );

    await supabaseAdmin
      .from("comments")
      .update({ replied_at: new Date().toISOString() })
      .eq("id", comment.id);

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      page_id: page.id,
      event_type: "comment_replied",
      description: `Replied to comment on ${page.fb_page_id}`,
      metadata: { fb_comment_id: comment.fb_comment_id, reply_id: result.id },
    });

    return { ok: true, replyId: result.id };
  });

export const moderateComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      commentId: z.string().uuid(),
      action: z.enum(["hide", "unhide", "delete"]),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { comment, page } = await loadCommentWithPage(userId, data.commentId);
    const { workspaceId } = await getContext(userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    if (data.action === "delete") {
      await deleteFbComment(creds, comment.fb_comment_id as string, page.page_access_token);
      await supabaseAdmin.from("comments").delete().eq("id", comment.id);
    } else {
      const hide = data.action === "hide";
      await setFbCommentHidden(creds, comment.fb_comment_id as string, page.page_access_token, hide);
      await supabaseAdmin
        .from("comments")
        .update({ is_hidden: hide })
        .eq("id", comment.id);
    }

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      page_id: page.id,
      event_type: `comment_${data.action}`,
      description: `Comment ${data.action} on ${page.fb_page_id}`,
      metadata: { fb_comment_id: comment.fb_comment_id },
    });

    return { ok: true };
  });

export const replyToMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      messageId: z.string().uuid(),
      text: z.string().min(1).max(2000),
      messagingType: z.enum(["RESPONSE", "UPDATE", "MESSAGE_TAG"]).optional().default("RESPONSE"),
      tag: z.string().max(64).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, helpers: { getMetaCredsForWorkspace, fetchManagedPages, publishPagePost, fetchRecentPagePosts, replyToFbComment, setFbCommentHidden, deleteFbComment, sendPageMessage, generateCaptionImage } } = await loadServerDeps();
    const userId = context.userId;
    const { message, page } = await loadMessageWithPage(userId, data.messageId);
    const { workspaceId } = await getContext(userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    const psid = (message.fb_user_id as string | null) ?? (message.conversation_id as string);
    if (!psid) throw new Error("No recipient PSID on this message");

    const result = await sendPageMessage(
      creds,
      page.page_access_token,
      psid,
      data.text,
      data.messagingType,
      data.tag,
    );

    await supabaseAdmin.from("messages").insert({
      page_id: page.id,
      conversation_id: message.conversation_id,
      fb_user_id: psid,
      direction: "out",
      content: data.text,
    });

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      page_id: page.id,
      event_type: "message_replied",
      description: `Sent Messenger reply on ${page.fb_page_id}`,
      metadata: { fb_message_id: result.message_id ?? null, recipient: psid },
    });

    return { ok: true, fbMessageId: result.message_id ?? null };
  });
