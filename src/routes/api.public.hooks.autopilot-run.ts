import { createFileRoute } from "@tanstack/react-router";
import { authorizeCron } from "@/server/cron-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getMetaCredsForWorkspace, publishPagePost, generateCaptionImage } from "@/server/meta.helpers";
import { callNvidiaAI, NVIDIA_MODELS } from "@/server/nvidia-ai.server";

// Cron-triggered: finds autopilot configs whose next_run_at <= now,
// generates AI content via NVIDIA and publishes it to the connected Facebook Page,
// then schedules the next run based on interval_minutes.
export const Route = createFileRoute("/api/public/hooks/autopilot-run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = authorizeCron(request);
        if (unauthorized) return unauthorized;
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

        let published = 0;
        let failed = 0;

        for (const cfg of due ?? []) {
          const nextRun = new Date(Date.now() + cfg.interval_minutes * 60_000).toISOString();
          try {
            const { data: page } = await supabaseAdmin
              .from("pages")
              .select("*")
              .eq("id", cfg.page_id)
              .maybeSingle();
            if (!page?.page_access_token || !page.workspace_id) {
              throw new Error("Page not connected");
            }

            // 1. Generate post content with NVIDIA AI
            const raw = await callNvidiaAI({
              model: NVIDIA_MODELS.nemotron,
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
            });

            const parsed = JSON.parse(raw || "{}") as {
              content?: string;
              risk?: string;
              reasoning?: string;
            };
            const content = parsed.content?.trim();
            if (!content) throw new Error("Empty AI content");

            // 2. Publish to Facebook
            const creds = await getMetaCredsForWorkspace(page.workspace_id);
            if (!creds) throw new Error("Meta credentials missing");
            const image = await generateCaptionImage(content);
            const r = await publishPagePost(creds, page.fb_page_id, page.page_access_token, content, image);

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
