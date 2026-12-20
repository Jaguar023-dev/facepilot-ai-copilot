import { createFileRoute } from "@tanstack/react-router";
import { authorizeCron } from "@/server/cron-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getMetaCredsForWorkspace,
  publishPagePost,
  generateCaptionImage,
} from "@/server/meta.helpers";

// Cron-triggered route: publishes posts whose scheduled_for <= now and status = 'scheduled'.
// Called by pg_cron every minute; requires the private CRON_SECRET bearer token.
export const Route = createFileRoute("/api/public/hooks/publish-scheduled")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = authorizeCron(request);
        if (unauthorized) return unauthorized;
        const now = new Date().toISOString();
        const { data: due, error } = await supabaseAdmin
          .from("posts")
          .select("*")
          .eq("status", "scheduled")
          .lte("scheduled_for", now)
          .limit(20);

        if (error) {
          console.error("Scheduler query error:", error);
          return new Response(JSON.stringify({ error: error.message }), { status: 500 });
        }

        let published = 0;
        let failed = 0;

        for (const post of due ?? []) {
          try {
            const { data: page } = await supabaseAdmin
              .from("pages")
              .select("*")
              .eq("id", post.page_id)
              .maybeSingle();
            if (!page?.page_access_token || !page.workspace_id) {
              await supabaseAdmin
                .from("posts")
                .update({ status: "failed" as never })
                .eq("id", post.id);
              failed++;
              continue;
            }

            const creds = await getMetaCredsForWorkspace(page.workspace_id);
            if (!creds) {
              failed++;
              continue;
            }

            const image = await generateCaptionImage(post.content);
            const r = await publishPagePost(creds, page.fb_page_id, page.page_access_token, post.content, image);

            await supabaseAdmin
              .from("posts")
              .update({
                status: "published" as never,
                fb_post_id: r.id,
                published_at: new Date().toISOString(),
              })
              .eq("id", post.id);

            await supabaseAdmin.from("audit_logs").insert({
              user_id: post.user_id,
              page_id: page.id,
              event_type: "post_published_scheduled",
              description: `Auto-published scheduled post to ${page.name}`,
              metadata: { fb_post_id: r.id, post_id: post.id },
            });

            published++;
          } catch (e) {
            console.error("Publish failed:", e);
            await supabaseAdmin
              .from("posts")
              .update({ status: "failed" as never })
              .eq("id", post.id);
            failed++;
          }
        }

        return new Response(JSON.stringify({ checked: due?.length ?? 0, published, failed }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
