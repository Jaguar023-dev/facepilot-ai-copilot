// Content Manager — sync Facebook Page posts, bulk operations (delete/archive/export),
// post editing, duplication. All Graph calls are server-side using stored page_access_token.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GRAPH_VERSION = (process.env.META_GRAPH_VERSION || "v21.0").toLowerCase();

async function loadAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertPageOwner(userId: string, pageId: string) {
  const admin = await loadAdmin();
  const { data } = await admin
    .from("pages")
    .select("id, user_id, name, fb_page_id, page_access_token, workspace_id")
    .eq("id", pageId)
    .maybeSingle();
  if (!data || data.user_id !== userId) throw new Error("Forbidden: page not owned by user");
  if (!data.page_access_token) throw new Error("Page is not connected. Reconnect in Settings.");
  return data;
}

async function audit(opts: {
  user_id: string;
  page_id?: string | null;
  event_type: string;
  description?: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = await loadAdmin();
  await admin.from("audit_logs").insert({
    user_id: opts.user_id,
    page_id: opts.page_id ?? null,
    event_type: opts.event_type,
    description: opts.description ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    metadata: (opts.metadata ?? {}) as any,
  });
}

function extractHashtags(caption: string | null | undefined): string[] {
  if (!caption) return [];
  const matches = caption.match(/#[\p{L}\p{N}_]+/gu);
  return matches ? Array.from(new Set(matches.map((s) => s.toLowerCase()))) : [];
}

function classifyType(p: {
  status_type?: string;
  attachments?: { data?: Array<{ type?: string; media_type?: string }> };
}): string {
  const att = p.attachments?.data?.[0];
  const t = (att?.media_type || att?.type || p.status_type || "").toLowerCase();
  if (t.includes("reel") || t === "video_inline") return "reel";
  if (t.includes("video")) return "video";
  if (t.includes("photo") || t.includes("image") || t === "added_photos") return "image";
  if (t.includes("link") || t.includes("share")) return "link";
  return "text";
}

interface FbFeedItem {
  id: string;
  message?: string;
  created_time?: string;
  scheduled_publish_time?: number;
  is_published?: boolean;
  permalink_url?: string;
  status_type?: string;
  full_picture?: string;
  attachments?: {
    data?: Array<{
      media_type?: string;
      type?: string;
      media?: { image?: { src?: string }; source?: string };
    }>;
  };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
  shares?: { count?: number };
  insights?: {
    data?: Array<{ name: string; values?: Array<{ value?: number }> }>;
  };
}

// Sync up to `limit` posts (paginated). Upserts into fb_page_posts.
export const syncPagePosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();

    const fields = [
      "id",
      "message",
      "created_time",
      "scheduled_publish_time",
      "is_published",
      "permalink_url",
      "status_type",
      "full_picture",
      "attachments{media_type,type,media}",
      "reactions.summary(total_count)",
      "comments.summary(total_count)",
      "shares",
      "insights.metric(post_impressions,post_impressions_unique).limit(2)",
    ].join(",");

    const baseUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${page.fb_page_id}/feed`;
    const params = new URLSearchParams({
      access_token: page.page_access_token!,
      fields,
      limit: "50",
    });
    let url: string | null = `${baseUrl}?${params.toString()}`;
    let fetched = 0;
    let upserted = 0;
    const errors: string[] = [];

    while (url && fetched < data.limit) {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text();
        errors.push(`Graph ${res.status}: ${body.slice(0, 400)}`);
        break;
      }
      const json = (await res.json()) as {
        data?: FbFeedItem[];
        paging?: { next?: string };
      };
      const items = json.data ?? [];
      for (const item of items) {
        const hashtags = extractHashtags(item.message);
        const att = item.attachments?.data?.[0];
        const mediaUrl =
          item.full_picture ||
          att?.media?.source ||
          att?.media?.image?.src ||
          null;
        const insights = item.insights?.data ?? [];
        const impressions = insights.find((m) => m.name === "post_impressions")?.values?.[0]?.value ?? 0;
        const reach = insights.find((m) => m.name === "post_impressions_unique")?.values?.[0]?.value ?? 0;
        const status =
          item.is_published === false
            ? item.scheduled_publish_time
              ? "scheduled"
              : "draft"
            : "published";
        const row = {
          user_id: context.userId,
          page_id: page.id,
          fb_post_id: item.id,
          caption: item.message ?? null,
          post_type: classifyType(item),
          media_url: mediaUrl,
          thumbnail_url: item.full_picture ?? null,
          permalink: item.permalink_url ?? null,
          status,
          published_at: item.created_time ?? null,
          scheduled_at: item.scheduled_publish_time
            ? new Date(item.scheduled_publish_time * 1000).toISOString()
            : null,
          reactions: item.reactions?.summary?.total_count ?? 0,
          comments_count: item.comments?.summary?.total_count ?? 0,
          shares_count: item.shares?.count ?? 0,
          reach: Number(reach) || 0,
          impressions: Number(impressions) || 0,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          raw_insights: { insights, attachments: item.attachments } as any,
          hashtags,
          synced_at: new Date().toISOString(),
        };
        const { error: upErr } = await admin
          .from("fb_page_posts")
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .upsert(row as any, { onConflict: "page_id,fb_post_id" });
        if (upErr) errors.push(upErr.message);
        else upserted += 1;
        fetched += 1;
        if (fetched >= data.limit) break;
      }
      url = json.paging?.next ?? null;
    }

    await audit({
      user_id: context.userId,
      page_id: page.id,
      event_type: "content.sync",
      description: `Synced ${upserted} posts for page ${page.name}`,
      metadata: { fetched, upserted, errors: errors.slice(0, 5) },
    });

    return { fetched, upserted, errors: errors.slice(0, 5) };
  });

// Single post delete (Graph DELETE /{post-id})
async function deleteFbPost(fbPostId: string, accessToken: string): Promise<{ ok: boolean; code?: string; message?: string }> {
  const res = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(fbPostId)}?access_token=${encodeURIComponent(accessToken)}`,
    { method: "DELETE" },
  );
  if (res.ok) return { ok: true };
  let parsed: { error?: { code?: number; message?: string; type?: string } } = {};
  try {
    parsed = (await res.json()) as typeof parsed;
  } catch {
    /* ignore */
  }
  return {
    ok: false,
    code: String(parsed.error?.code ?? res.status),
    message: parsed.error?.message ?? `HTTP ${res.status}`,
  };
}

// Start a bulk operation. Returns operation id. Worker drains the items asynchronously.
export const startBulkOperation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        opType: z.enum(["delete", "archive", "export"]),
        fbPostIds: z.array(z.string().min(1)).min(1).max(5000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();

    const { data: op, error } = await admin
      .from("bulk_operations")
      .insert({
        user_id: context.userId,
        page_id: page.id,
        op_type: data.opType,
        status: "queued",
        total: data.fbPostIds.length,
        payload: { count: data.fbPostIds.length },
      })
      .select("id")
      .single();
    if (error || !op) throw new Error(error?.message ?? "Failed to create bulk op");

    // Items
    const items = data.fbPostIds.map((fbId) => ({
      operation_id: op.id,
      user_id: context.userId,
      fb_post_id: fbId,
      status: "pending",
    }));
    // Chunk inserts
    for (let i = 0; i < items.length; i += 500) {
      await admin.from("bulk_operation_items").insert(items.slice(i, i + 500));
    }

    await audit({
      user_id: context.userId,
      page_id: page.id,
      event_type: `content.bulk_${data.opType}.started`,
      description: `Bulk ${data.opType} queued for ${data.fbPostIds.length} posts`,
      metadata: { operation_id: op.id },
    });

    return { operationId: op.id };
  });

// Cancel / pause / resume a bulk op
export const controlBulkOperation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        operationId: z.string().uuid(),
        action: z.enum(["pause", "resume", "cancel", "retry_failed"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const admin = await loadAdmin();
    const { data: op } = await admin
      .from("bulk_operations")
      .select("id, user_id, status")
      .eq("id", data.operationId)
      .maybeSingle();
    if (!op || op.user_id !== context.userId) throw new Error("Forbidden");
    let newStatus = op.status;
    if (data.action === "pause") newStatus = "paused";
    if (data.action === "resume") newStatus = "queued";
    if (data.action === "cancel") newStatus = "cancelled";
    await admin.from("bulk_operations").update({ status: newStatus }).eq("id", op.id);
    if (data.action === "retry_failed") {
      await admin
        .from("bulk_operation_items")
        .update({ status: "pending", error_code: null, error_message: null })
        .eq("operation_id", op.id)
        .eq("status", "failed");
      await admin.from("bulk_operations").update({ status: "queued" }).eq("id", op.id);
    }
    return { ok: true };
  });

// Worker drain — called by cron OR inline by the start handler.
// Processes up to `batch` pending items for queued ops belonging to ANY user.
export async function drainBulkWorker(batch = 20): Promise<{ processed: number }> {
  const admin = await loadAdmin();
  const { data: ops } = await admin
    .from("bulk_operations")
    .select("id, user_id, page_id, op_type, status")
    .eq("status", "queued")
    .limit(5);
  let processed = 0;
  for (const op of ops ?? []) {
    await admin
      .from("bulk_operations")
      .update({ status: "running", started_at: new Date().toISOString() })
      .eq("id", op.id);

    const { data: page } = await admin
      .from("pages")
      .select("id, fb_page_id, page_access_token, name")
      .eq("id", op.page_id!)
      .maybeSingle();
    if (!page?.page_access_token) {
      await admin
        .from("bulk_operations")
        .update({ status: "failed", error: "Page not connected", finished_at: new Date().toISOString() })
        .eq("id", op.id);
      continue;
    }

    const { data: items } = await admin
      .from("bulk_operation_items")
      .select("id, fb_post_id, retries")
      .eq("operation_id", op.id)
      .eq("status", "pending")
      .limit(batch);

    for (const item of items ?? []) {
      // Re-check op not cancelled/paused
      const { data: live } = await admin
        .from("bulk_operations")
        .select("status")
        .eq("id", op.id)
        .single();
      if (live?.status === "cancelled" || live?.status === "paused") break;

      let okResult = false;
      let errCode: string | null = null;
      let errMsg: string | null = null;

      try {
        if (op.op_type === "delete") {
          const r = await deleteFbPost(item.fb_post_id, page.page_access_token);
          okResult = r.ok;
          if (!r.ok) {
            errCode = r.code ?? null;
            errMsg = r.message ?? null;
          } else {
            await admin
              .from("fb_page_posts")
              .update({ status: "deleted" })
              .eq("page_id", page.id)
              .eq("fb_post_id", item.fb_post_id);
          }
        } else if (op.op_type === "archive") {
          const { data: post } = await admin
            .from("fb_page_posts")
            .select("*")
            .eq("page_id", page.id)
            .eq("fb_post_id", item.fb_post_id)
            .maybeSingle();
          if (post) {
            await admin.from("fb_post_archive").insert({
              user_id: op.user_id,
              page_id: page.id,
              fb_post_id: item.fb_post_id,
              caption: post.caption,
              media_refs: { media_url: post.media_url, thumbnail_url: post.thumbnail_url },
              analytics: {
                reactions: post.reactions,
                comments_count: post.comments_count,
                shares_count: post.shares_count,
                reach: post.reach,
                impressions: post.impressions,
              },
              snapshot: post,
            });
            await admin
              .from("fb_page_posts")
              .update({ status: "archived" })
              .eq("id", post.id);
          }
          okResult = true;
        } else if (op.op_type === "export") {
          okResult = true; // export aggregates on read side
        }
      } catch (err: unknown) {
        errMsg = err instanceof Error ? err.message : String(err);
      }

      await admin
        .from("bulk_operation_items")
        .update({
          status: okResult ? "succeeded" : "failed",
          error_code: errCode,
          error_message: errMsg,
          retries: (item.retries ?? 0) + (okResult ? 0 : 1),
          processed_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      // Increment op counters
      await admin.rpc;
      const { data: cur } = await admin
        .from("bulk_operations")
        .select("succeeded, failed, processed")
        .eq("id", op.id)
        .single();
      await admin
        .from("bulk_operations")
        .update({
          succeeded: (cur?.succeeded ?? 0) + (okResult ? 1 : 0),
          failed: (cur?.failed ?? 0) + (okResult ? 0 : 1),
          processed: (cur?.processed ?? 0) + 1,
        })
        .eq("id", op.id);

      processed += 1;
      // Gentle rate-limit pacing
      await new Promise((r) => setTimeout(r, 250));
    }

    // Mark complete if no more pending
    const { count: pendingLeft } = await admin
      .from("bulk_operation_items")
      .select("id", { count: "exact", head: true })
      .eq("operation_id", op.id)
      .eq("status", "pending");
    if (!pendingLeft) {
      await admin
        .from("bulk_operations")
        .update({ status: "completed", finished_at: new Date().toISOString() })
        .eq("id", op.id);
      await audit({
        user_id: op.user_id,
        page_id: op.page_id,
        event_type: `content.bulk_${op.op_type}.completed`,
        description: `Bulk ${op.op_type} completed`,
        metadata: { operation_id: op.id },
      });
    } else {
      await admin.from("bulk_operations").update({ status: "queued" }).eq("id", op.id);
    }
  }
  return { processed };
}

// Trigger one drain pass (callable from UI to make ops progress instantly).
export const tickBulkWorker = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    return drainBulkWorker(50);
  });

// Edit a post (caption/message only — FB only allows message edits via Graph).
export const editPagePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        fbPostId: z.string().min(1),
        caption: z.string().min(1).max(5000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(data.fbPostId)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: data.caption,
          access_token: page.page_access_token,
        }),
      },
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Edit failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const admin = await loadAdmin();
    await admin
      .from("fb_page_posts")
      .update({ caption: data.caption, hashtags: extractHashtags(data.caption) })
      .eq("page_id", page.id)
      .eq("fb_post_id", data.fbPostId);
    await audit({
      user_id: context.userId,
      page_id: page.id,
      event_type: "content.post_edited",
      metadata: { fb_post_id: data.fbPostId },
    });
    return { ok: true };
  });

// Duplicate (repost now) — publishes a new post with same caption + media url.
export const duplicatePagePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        fbPostId: z.string().min(1),
        caption: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();
    const { data: src } = await admin
      .from("fb_page_posts")
      .select("caption, media_url, post_type")
      .eq("page_id", page.id)
      .eq("fb_post_id", data.fbPostId)
      .maybeSingle();
    if (!src) throw new Error("Source post not found");

    const caption = data.caption ?? src.caption ?? "";
    const body: Record<string, string> = {
      access_token: page.page_access_token!,
      message: caption,
    };
    let endpoint = `https://graph.facebook.com/${GRAPH_VERSION}/${page.fb_page_id}/feed`;
    if (src.media_url && (src.post_type === "image" || src.post_type === "photo")) {
      endpoint = `https://graph.facebook.com/${GRAPH_VERSION}/${page.fb_page_id}/photos`;
      body.url = src.media_url;
      body.caption = caption;
      delete body.message;
    }
    const params = new URLSearchParams(body);
    const res = await fetch(endpoint, { method: "POST", body: params });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Duplicate failed (${res.status}): ${txt.slice(0, 300)}`);
    }
    await audit({
      user_id: context.userId,
      page_id: page.id,
      event_type: "content.post_duplicated",
      metadata: { source_fb_post_id: data.fbPostId },
    });
    return { ok: true };
  });

// AI analyze selected posts (Lovable AI Gateway).
export const analyzePosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        fbPostIds: z.array(z.string()).min(1).max(200),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();
    const { data: posts } = await admin
      .from("fb_page_posts")
      .select("caption, post_type, published_at, reactions, comments_count, shares_count, reach, impressions, hashtags")
      .eq("page_id", page.id)
      .in("fb_post_id", data.fbPostIds);

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");
    const prompt = `Analyze these ${posts?.length ?? 0} Facebook Page posts and return JSON with keys: top_topics (string[]), best_posting_times (string[]), audience_interests (string[]), engagement_patterns (string), viral_indicators (string[]). Posts:\n${JSON.stringify(posts ?? []).slice(0, 12000)}`;
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are a social media analytics expert. Return ONLY valid JSON." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`AI gateway ${res.status}`);
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content ?? "{}";
    const cleaned = text.replace(/^```json\s*|```\s*$/g, "").trim();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { raw: text };
    }
    await audit({
      user_id: context.userId,
      page_id: page.id,
      event_type: "content.ai_analyze",
      metadata: { count: posts?.length ?? 0 },
    });
    return parsed as Record<string, unknown> as { [key: string]: unknown };
  });

// Restore archived post (locally; re-publish requires duplicate).
export const restoreArchivedPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ archiveId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const admin = await loadAdmin();
    const { data: arc } = await admin
      .from("fb_post_archive")
      .select("*")
      .eq("id", data.archiveId)
      .maybeSingle();
    if (!arc || arc.user_id !== context.userId) throw new Error("Forbidden");
    await admin
      .from("fb_page_posts")
      .update({ status: "published" })
      .eq("page_id", arc.page_id)
      .eq("fb_post_id", arc.fb_post_id);
    await admin.from("fb_post_archive").delete().eq("id", arc.id);
    return { ok: true };
  });
