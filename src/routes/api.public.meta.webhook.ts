import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findCredsByVerifyToken } from "@/server/meta.helpers";

// Verify Meta's X-Hub-Signature-256 header against any configured app secret.
async function verifySignature(rawBody: string, signature: string | null): Promise<boolean> {
  if (!signature || !signature.startsWith("sha256=")) return false;
  const provided = signature.slice("sha256=".length);
  const { data: creds } = await supabaseAdmin
    .from("integration_credentials")
    .select("meta_app_secret")
    .eq("provider", "meta");
  for (const c of creds ?? []) {
    if (!c.meta_app_secret) continue;
    const expected = createHmac("sha256", c.meta_app_secret).update(rawBody).digest("hex");
    try {
      if (
        provided.length === expected.length &&
        timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"))
      ) {
        return true;
      }
    } catch {
      // length mismatch — skip
    }
  }
  return false;
}

interface FbChange {
  field: string;
  value: Record<string, unknown> & {
    item?: string;
    verb?: string;
    comment_id?: string;
    post_id?: string;
    message?: string;
    from?: { id?: string; name?: string };
    sender?: { id?: string };
    recipient?: { id?: string };
  };
}

interface FbEntry {
  id: string;
  time: number;
  changes?: FbChange[];
  messaging?: Array<{
    sender?: { id?: string };
    recipient?: { id?: string };
    timestamp?: number;
    message?: { mid?: string; text?: string };
  }>;
}

export const Route = createFileRoute("/api/public/meta/webhook")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const mode = url.searchParams.get("hub.mode");
        const token = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge");

        if (mode !== "subscribe" || !token || !challenge) {
          return new Response("Bad request", { status: 400 });
        }

        const creds = await findCredsByVerifyToken(token);
        if (!creds) return new Response("Forbidden", { status: 403 });

        return new Response(challenge, { status: 200 });
      },

      POST: async ({ request }) => {
        const raw = await request.text();
        const sig = request.headers.get("x-hub-signature-256");
        const ok = await verifySignature(raw, sig);
        if (!ok) return new Response("Invalid signature", { status: 401 });

        let body: { object?: string; entry?: FbEntry[] };
        try {
          body = JSON.parse(raw);
        } catch {
          return new Response("Bad JSON", { status: 400 });
        }

        // Process each entry; identify the page from entry.id (Page ID).
        for (const entry of body.entry ?? []) {
          const { data: page } = await supabaseAdmin
            .from("pages")
            .select("id, user_id")
            .eq("fb_page_id", entry.id)
            .maybeSingle();
          if (!page) continue;

          // Comments / feed changes
          for (const change of entry.changes ?? []) {
            if (change.field === "feed" && change.value?.item === "comment") {
              const v = change.value;
              await supabaseAdmin.from("comments").insert({
                page_id: page.id,
                post_id: null,
                fb_comment_id: v.comment_id ?? null,
                author_name: v.from?.name ?? null,
                author_fb_id: v.from?.id ?? null,
                content: typeof v.message === "string" ? v.message : "",
                sentiment: null,
                risk_level: "low",
              });
            }
          }

          // Messenger messages
          for (const m of entry.messaging ?? []) {
            if (!m.message?.text || !m.sender?.id) continue;
            await supabaseAdmin.from("messages").insert({
              page_id: page.id,
              conversation_id: m.sender.id,
              fb_user_id: m.sender.id,
              direction: "in",
              content: m.message.text,
            });
          }
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
