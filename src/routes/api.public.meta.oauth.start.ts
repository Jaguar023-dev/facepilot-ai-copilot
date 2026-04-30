import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getMetaCredsForWorkspace,
  META_LOGIN_SCOPES,
  META_PAGE_SCOPES,
} from "@/server/meta.helpers";

export const Route = createFileRoute("/api/public/meta/oauth/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const userId = url.searchParams.get("user_id");
        let workspaceId = url.searchParams.get("workspace_id");

        if (!userId) {
          return new Response("Missing user_id", { status: 400 });
        }

        // Resolve / auto-provision workspace owned by this user.
        if (!workspaceId) {
          const { data: ws } = await supabaseAdmin
            .from("workspaces")
            .select("id")
            .eq("owner_id", userId)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (ws) {
            workspaceId = ws.id;
          } else {
            const { data: created, error: ce } = await supabaseAdmin
              .from("workspaces")
              .insert({ name: "My Workspace", owner_id: userId })
              .select("id")
              .single();
            if (ce || !created) {
              return new Response(`Could not create workspace: ${ce?.message ?? "unknown"}`, { status: 500 });
            }
            workspaceId = created.id;
          }
        } else {
          const { data: ws } = await supabaseAdmin
            .from("workspaces")
            .select("id, owner_id")
            .eq("id", workspaceId)
            .maybeSingle();
          if (!ws || ws.owner_id !== userId) {
            return new Response("Forbidden", { status: 403 });
          }
        }

        const creds = await getMetaCredsForWorkspace(workspaceId);
        if (!creds) {
          return new Response(
            "Meta credentials not configured. Set META_APP_ID and META_APP_SECRET in project secrets.",
            { status: 400 },
          );
        }

        const state = `${workspaceId}:${userId}:${crypto.randomUUID()}`;
        const redirectUri = creds.meta_redirect_uri ?? `${url.origin}/api/public/meta/oauth/callback`;

        // Determine which scopes to request. Default = minimal login.
        // Pass ?scope=pages to request Page management permissions after the
        // user has agreed to connect a Page.
        const scopeMode = url.searchParams.get("scope");
        const scopes =
          scopeMode === "pages"
            ? [...META_LOGIN_SCOPES, ...META_PAGE_SCOPES]
            : META_LOGIN_SCOPES;

        const dialog = new URL(`https://www.facebook.com/${creds.meta_graph_version}/dialog/oauth`);
        dialog.searchParams.set("client_id", creds.meta_app_id);
        dialog.searchParams.set("redirect_uri", redirectUri);
        dialog.searchParams.set("scope", scopes.join(","));
        dialog.searchParams.set("state", state);
        dialog.searchParams.set("response_type", "code");
        if (scopeMode === "pages") {
          dialog.searchParams.set("auth_type", "rerequest");
        }

        return Response.redirect(dialog.toString(), 302);
      },
    },
  },
});
