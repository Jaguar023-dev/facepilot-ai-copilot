import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getMetaCredsForWorkspace, META_SCOPES, graphUrl } from "@/server/meta.helpers";

export const Route = createFileRoute("/api/public/meta/oauth/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const userId = url.searchParams.get("user_id");
        const workspaceId = url.searchParams.get("workspace_id");

        if (!userId || !workspaceId) {
          return new Response("Missing user_id or workspace_id", { status: 400 });
        }

        // Verify the workspace belongs to the user (defense in depth).
        const { data: ws } = await supabaseAdmin
          .from("workspaces")
          .select("id, owner_id")
          .eq("id", workspaceId)
          .maybeSingle();
        if (!ws || ws.owner_id !== userId) {
          return new Response("Forbidden", { status: 403 });
        }

        const creds = await getMetaCredsForWorkspace(workspaceId);
        if (!creds) {
          return new Response(
            "Meta credentials not configured. Go to Settings → Meta Integration.",
            { status: 400 },
          );
        }

        const state = `${workspaceId}:${userId}:${crypto.randomUUID()}`;
        const redirectUri = creds.meta_redirect_uri ?? `${url.origin}/api/public/meta/oauth/callback`;

        const dialog = new URL(`https://www.facebook.com/${creds.meta_graph_version}/dialog/oauth`);
        dialog.searchParams.set("client_id", creds.meta_app_id);
        dialog.searchParams.set("redirect_uri", redirectUri);
        dialog.searchParams.set("scope", META_SCOPES.join(","));
        dialog.searchParams.set("state", state);
        dialog.searchParams.set("response_type", "code");

        // Touch graphUrl so unused-import warnings stay quiet (helper kept for future use).
        void graphUrl;

        return Response.redirect(dialog.toString(), 302);
      },
    },
  },
});
