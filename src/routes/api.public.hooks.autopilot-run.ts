import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getMetaCredsForWorkspace, publishPagePost } from "@/server/meta.helpers";

// Cron-triggered: finds autopilot configs whose next_run_at <= now,
// generates AI content and publishes it to the connected Facebook Page,
// then schedules the next run based on interval_minutes.
export const Route = createFileRoute("/api/public/hooks/autopilot-run")({
  server: {
    handlers: {
      POST: async () => {
        const now = new Date().toISOString();
        const { data: due, error } = await supabaseAdmin
          .from("autopilot_configs")
          .select("*")
          .eq("enabled", true)
          .lte("next_run_at", now)
          .limit(10);

        if (error) {
          console.error("Autopilot query error:", error);
          return new Response(JSON.stringify({ error: error.message }), { status: 500 });
        }

        const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
        let published = 0;
        let failed = 0;

        for (const cfg of due ?? []) {
          const nextRun = new Date(Date.now() + cfg.interval_minutes * 60_000).toISOString();
          try {
            if (!LOVABLE_API_KEY) throw new Error("AI gateway not configured");

            const { data: page } = await supabaseAdmin
              .from("pages")
              .select("*")
              .eq("id", cfg.page_id)
              .maybeSingle();
            if (!page?.page_access_token || !page.workspace_id) {
              throw new Error("Page not connected");
            }

            // 1. Generate post content with Lovable AI
            const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${LOVABLE_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: "google/gemini-2.5-flash",
                messages: [
                  {
                    role: "system",
                    content:
                      "You are FACEPILOT AI auto-pilot. Draft fresh, engaging Facebook Page posts that vary each time. Respond as JSON: { content: string, risk: 'low'|'medium'|'high', reasoning: string }. Keep it safe, on-brand, and policy-compliant.",
                  },
                  {
                    role: "user",
                    content: `Page: ${page.name}\nTopic / brief: ${cfg.topic}\nTone: ${cfg.tone}\nLanguage: ${cfg.language}\nCurrent time: ${new Date().toISOString()}\n\nGenerate a single fresh post. Avoid repeating exact phrasing of past posts.`,
                  },
                ],
                response_format: { type: "json_object" },
              }),
            });
            if (!aiRes.ok) throw new Error(`AI failed (${aiRes.status})`);
            const aiJson = await aiRes.json();
            const parsed = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}") as {
              content?: string;
              risk?: string;
              reasoning?: string;
            };
            const content = parsed.content?.trim();
            if (!content) throw new Error("Empty AI content");

            // 2. Publish to Facebook
            const creds = await getMetaCredsForWorkspace(page.workspace_id);
            if (!creds) throw new Error("Meta credentials missing");
            const r = await publishPagePost(creds, page.fb_page_id, page.page_access_token, content);

            // 3. Record the post
            await supabaseAdmin.from("posts").insert({
              user_id: cfg.user_id,
              page_id: page.id,
              content,
              ai_generated: true,
              ai_reasoning: parsed.reasoning ?? "Auto-pilot generated",
              risk_level: (parsed.risk ?? "low") as never,
              status: "published" as never,
              language: (cfg.language ?? "en").slice(0, 8).toLowerCase(),
              fb_post_id: r.id,
              published_at: new Date().toISOString(),
            });

            await supabaseAdmin.from("audit_logs").insert({
              user_id: cfg.user_id,
              page_id: page.id,
              event_type: "autopilot_published",
              description: `Auto-pilot posted to ${page.name}`,
              metadata: { fb_post_id: r.id, config_id: cfg.id },
            });

            await supabaseAdmin
              .from("autopilot_configs")
              .update({
                last_run_at: new Date().toISOString(),
                next_run_at: nextRun,
                last_error: null,
              })
              .eq("id", cfg.id);

            published++;
          } catch (e) {
            console.error("Autopilot run failed:", e);
            await supabaseAdmin
              .from("autopilot_configs")
              .update({
                last_run_at: new Date().toISOString(),
                next_run_at: nextRun,
                last_error: e instanceof Error ? e.message : String(e),
              })
              .eq("id", cfg.id);
            failed++;
          }
        }

        return new Response(
          JSON.stringify({ checked: due?.length ?? 0, published, failed }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
