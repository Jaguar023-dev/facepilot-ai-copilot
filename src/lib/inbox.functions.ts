// Conversation memory + AI draft replies for Messenger / Comments.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
  at: string;
}

const MAX_TURNS = 12;

async function loadAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertPageOwner(userId: string, pageId: string) {
  const admin = await loadAdmin();
  const { data } = await admin.from("pages").select("user_id, name").eq("id", pageId).maybeSingle();
  if (!data || data.user_id !== userId) throw new Error("Forbidden");
  return data;
}

export const getConversationContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ pageId: z.string().uuid(), conversationId: z.string().min(1).max(256) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();
    const { data: row } = await admin
      .from("conversation_context")
      .select("turns, updated_at")
      .eq("page_id", data.pageId)
      .eq("conversation_id", data.conversationId)
      .maybeSingle();
    return {
      turns: ((row?.turns as ConversationTurn[] | null) ?? []) as ConversationTurn[],
      updated_at: row?.updated_at ?? null,
    };
  });

export const appendConversationTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        conversationId: z.string().min(1).max(256),
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();
    const { data: existing } = await admin
      .from("conversation_context")
      .select("id, turns")
      .eq("page_id", data.pageId)
      .eq("conversation_id", data.conversationId)
      .maybeSingle();
    const prev = (existing?.turns as ConversationTurn[] | null) ?? [];
    const next: ConversationTurn[] = [
      ...prev,
      { role: data.role, content: data.content, at: new Date().toISOString() },
    ].slice(-MAX_TURNS);
    if (existing) {
      await admin.from("conversation_context").update({ turns: next as never }).eq("id", existing.id);
    } else {
      await admin.from("conversation_context").insert([{
        page_id: data.pageId,
        conversation_id: data.conversationId,
        turns: next as never,
      }] as never);
    }
    return { ok: true as const, turns: next };
  });

const SYSTEM = `You are the FacePilotAI assistant replying on a Facebook Page.
- Be concise, helpful, and on-brand (warm, professional).
- Match the user's language.
- Never invent prices, dates, or facts. If unsure, offer to help further.
- Skip the reply if the message is spam, hostile, or off-topic — return { skip: true, reason: "..." }.
- Otherwise return { skip: false, reply: "...", sentiment: "positive|neutral|negative|mixed", intent: "..." }.`;

export const generateAutoReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        kind: z.enum(["comment", "message"]),
        text: z.string().min(1).max(4000),
        authorName: z.string().max(256).optional(),
        conversationId: z.string().max(256).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await assertPageOwner(context.userId, data.pageId);
    const admin = await loadAdmin();

    let history: ConversationTurn[] = [];
    if (data.kind === "message" && data.conversationId) {
      const { data: row } = await admin
        .from("conversation_context")
        .select("turns")
        .eq("page_id", data.pageId)
        .eq("conversation_id", data.conversationId)
        .maybeSingle();
      history = (row?.turns as ConversationTurn[] | null) ?? [];
    }

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("AI gateway not configured");

    const messages = [
      { role: "system", content: `${SYSTEM}\n\nPage: ${page.name}` },
      ...history.map((t) => ({ role: t.role, content: t.content })),
      {
        role: "user",
        content: `[${data.kind} from ${data.authorName ?? "user"}]\n${data.text}`,
      },
    ];

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) throw new Error(`AI auto-reply failed (${res.status})`);
    const json = await res.json();
    const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as {
      skip?: boolean;
      reason?: string;
      reply?: string;
      sentiment?: string;
      intent?: string;
    };
    return {
      skip: !!parsed.skip,
      reason: parsed.reason ?? null,
      reply: parsed.reply ?? null,
      sentiment: parsed.sentiment ?? null,
      intent: parsed.intent ?? null,
    };
  });
