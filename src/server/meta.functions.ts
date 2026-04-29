import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getMetaCredsForWorkspace,
  fetchManagedPages,
  publishPagePost,
  fetchRecentPagePosts,
} from "./meta.helpers";

// Lightweight check for the Settings UI: confirms server-side env credentials exist.
export const checkMetaConfig = createServerFn({ method: "GET" }).handler(async () => {
  return {
    configured: !!(process.env.META_APP_ID && process.env.META_APP_SECRET),
    hasVerifyToken: !!process.env.META_WEBHOOK_VERIFY_TOKEN,
  };
});

// Resolve the user's primary workspace + active FB connection. Auto-creates a workspace if missing.
async function getContext(userId: string) {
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
    const userId = context.userId;
    const { workspaceId } = await getContext(userId);
    const creds = await getMetaCredsForWorkspace(workspaceId);
    if (!creds) throw new Error("Meta credentials not configured");

    const { data: post } = await supabaseAdmin
      .from("posts")
      .select("*")
      .eq("id", data.postId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!post) throw new Error("Post not found");

    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("*")
      .eq("id", post.page_id)
      .maybeSingle();
    if (!page?.page_access_token) throw new Error("Page not connected");

    const result = await publishPagePost(
      creds,
      page.fb_page_id,
      page.page_access_token,
      post.content,
    );

    await supabaseAdmin
      .from("posts")
      .update({
        status: "published",
        fb_post_id: result.id,
        published_at: new Date().toISOString(),
      })
      .eq("id", post.id);

    await supabaseAdmin.from("audit_logs").insert({
      user_id: userId,
      page_id: page.id,
      event_type: "post_published",
      description: `Published post to ${page.name}`,
      metadata: { fb_post_id: result.id },
    });

    return { success: true, fbPostId: result.id };
  });

// Brand-voice scanner: pulls recent Page posts and asks AI to analyze tone, themes, audience.
export const scanBrandVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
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
