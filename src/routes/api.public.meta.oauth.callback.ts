import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getMetaCredsForWorkspace,
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  fetchMe,
  fetchManagedPages,
} from "@/server/meta.helpers";
import { captureServerError } from "@/server/errors.server";

export const Route = createFileRoute("/api/public/meta/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const error = url.searchParams.get("error");

        const appUrl = `${url.origin}/pages`;

        if (error) {
          return Response.redirect(`${appUrl}?meta_error=${encodeURIComponent(error)}`, 302);
        }
        if (!code || !state) {
          return new Response("Missing code or state", { status: 400 });
        }

        const [workspaceId, userId] = state.split(":");
        if (!workspaceId || !userId) {
          return new Response("Invalid state", { status: 400 });
        }

        const creds = await getMetaCredsForWorkspace(workspaceId);
        if (!creds) return new Response("Meta credentials missing", { status: 400 });
        // Ensure redirect_uri matches the one used at /start (required by Meta).
        if (!creds.meta_redirect_uri) {
          creds.meta_redirect_uri = `${url.origin}/api/public/meta/oauth/callback`;
        }

        try {
          const short = await exchangeCodeForToken(creds, code);
          const long = await exchangeForLongLivedToken(creds, short.access_token);
          const me = await fetchMe(creds, long.access_token);

          const expiresAt = long.expires_in
            ? new Date(Date.now() + long.expires_in * 1000).toISOString()
            : null;

          // Upsert facebook connection.
          const { data: connection, error: connErr } = await supabaseAdmin
            .from("facebook_connections")
            .upsert(
              {
                user_id: userId,
                workspace_id: workspaceId,
                fb_user_id: me.id,
                fb_name: me.name ?? null,
                access_token: long.access_token,
                token_expires_at: expiresAt,
                scopes: null,
                status: "active",
                last_health_check: new Date().toISOString(),
              },
              { onConflict: "user_id,fb_user_id" as never },
            )
            .select()
            .single();

          if (connErr) {
            // Try plain insert if upsert constraint is missing.
            const { data: existing } = await supabaseAdmin
              .from("facebook_connections")
              .select("id")
              .eq("user_id", userId)
              .eq("fb_user_id", me.id)
              .maybeSingle();

            if (existing) {
              await supabaseAdmin
                .from("facebook_connections")
                .update({
                  access_token: long.access_token,
                  token_expires_at: expiresAt,
                  fb_name: me.name ?? null,
                  status: "active",
                  last_health_check: new Date().toISOString(),
                })
                .eq("id", existing.id);
            } else {
              await supabaseAdmin.from("facebook_connections").insert({
                user_id: userId,
                workspace_id: workspaceId,
                fb_user_id: me.id,
                fb_name: me.name ?? null,
                access_token: long.access_token,
                token_expires_at: expiresAt,
                status: "active",
                last_health_check: new Date().toISOString(),
              });
            }
          }

          // Fetch and sync managed pages.
          const pages = await fetchManagedPages(creds, long.access_token);
          const { data: connRow } = await supabaseAdmin
            .from("facebook_connections")
            .select("id")
            .eq("user_id", userId)
            .eq("fb_user_id", me.id)
            .maybeSingle();
          const connectionId = connection?.id ?? connRow?.id ?? null;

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
              connection_id: connectionId,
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
          }

          await supabaseAdmin.from("audit_logs").insert({
            user_id: userId,
            event_type: "meta_oauth_success",
            description: `Connected ${pages.length} Facebook Page(s) for ${me.name ?? me.id}`,
            metadata: { fb_user_id: me.id, page_count: pages.length },
          });

          return Response.redirect(`${appUrl}?meta_connected=1&pages=${pages.length}`, 302);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Unknown error";
          console.error("OAuth callback error:", msg);
          await captureServerError("meta.oauth.callback", e, {
            userId,
            context: { workspaceId, stage: "callback", url: url.toString() },
          });
          return Response.redirect(`${appUrl}?meta_error=${encodeURIComponent(msg)}`, 302);
        }
      },
    },
  },
});
