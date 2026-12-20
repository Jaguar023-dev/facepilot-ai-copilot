// Cron-triggered: drains pending bulk operations (delete/archive) and triggers
// background sync for pages with stale data.
import { createFileRoute } from "@tanstack/react-router";
import { authorizeCron } from "@/server/cron-auth.server";
import { drainBulkWorker } from "@/lib/content-manager.functions";

export const Route = createFileRoute("/api/public/hooks/content-worker")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = authorizeCron(request);
        if (unauthorized) return unauthorized;
        try {
          const result = await drainBulkWorker(50);
          return new Response(JSON.stringify({ ok: true, ...result }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          return new Response(JSON.stringify({ ok: false, error: msg }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
