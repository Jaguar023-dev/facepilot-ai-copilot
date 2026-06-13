// Server functions for Facebook session persistence (long-lived tokens, refresh, connection health).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const PersistInput = z.object({
  short_token: z.string().min(10),
  fb_user_id: z.string().min(1),
  granted_scopes: z.array(z.string()).default([]),
});

export interface FacebookSessionInfo {
  connected: boolean;
  fb_user_id: string | null;
  expires_at: string | null;
  last_refreshed_at: string | null;
  granted_scopes: string[];
  seconds_until_expiry: number | null;
  health: "healthy" | "expiring" | "expired" | "disconnected";
}

function computeHealth(expiresAt: string | null): FacebookSessionInfo["health"] {
  if (!expiresAt) return "healthy"; // page tokens / non-expiring
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "expired";
  if (ms < 7 * 24 * 3600 * 1000) return "expiring"; // <7d
  return "healthy";
}

/**
 * Exchanges a short-lived FB user token for a long-lived (60d) one and persists it.
 * Also refreshes per-page tokens in facebook_connections.
 */
export const persistFacebookSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => PersistInput.parse(input))
  .handler(async ({ data, context }) => {
    const appId = process.env.META_APP_ID || "2797594713950128";
    const appSecret = process.env.META_APP_SECRET;
    const version = (process.env.META_GRAPH_VERSION || "v21.0").toLowerCase();
    if (!appSecret) throw new Error("Server is missing META_APP_SECRET");

    // 1. Exchange short -> long-lived
    const xchgUrl = new URL(`https://graph.facebook.com/${version}/oauth/access_token`);
    xchgUrl.searchParams.set("grant_type", "fb_exchange_token");
    xchgUrl.searchParams.set("client_id", appId);
    xchgUrl.searchParams.set("client_secret", appSecret);
    xchgUrl.searchParams.set("fb_exchange_token", data.short_token);

    const xRes = await fetch(xchgUrl.toString());
    if (!xRes.ok) {
      const body = await xRes.text();
      throw new Error(`Long-lived exchange failed (${xRes.status}): ${body.slice(0, 400)}`);
    }
    const xJson = (await xRes.json()) as { access_token: string; expires_in?: number };
    const longToken = xJson.access_token;
    const expiresAt = xJson.expires_in
      ? new Date(Date.now() + xJson.expires_in * 1000).toISOString()
      : new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString();

    // 2. Persist user session
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("facebook_sessions").upsert(
      {
        user_id: context.userId,
        fb_user_id: data.fb_user_id,
        access_token: longToken,
        token_type: "long_lived",
        expires_at: expiresAt,
        granted_scopes: data.granted_scopes,
        last_refreshed_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    // 3. Upsert facebook_connections (user-level row) + pages via /me/accounts
    const { data: ws } = await supabaseAdmin
      .from("workspaces")
      .select("id")
      .eq("owner_id", context.userId)
      .limit(1)
      .maybeSingle();
    const workspaceId = ws?.id ?? null;

    const { data: connRow } = await supabaseAdmin
      .from("facebook_connections")
      .upsert(
        {
          user_id: context.userId,
          workspace_id: workspaceId,
          fb_user_id: data.fb_user_id,
          access_token: longToken,
          token_expires_at: expiresAt,
          scopes: data.granted_scopes,
          status: "active",
          last_health_check: new Date().toISOString(),
          last_refreshed_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("id")
      .maybeSingle();

    try {
      const pagesUrl = new URL(`https://graph.facebook.com/${version}/me/accounts`);
      pagesUrl.searchParams.set("fields", "id,name,access_token,category,picture{url},followers_count");
      pagesUrl.searchParams.set("access_token", longToken);
      const pRes = await fetch(pagesUrl.toString());
      if (pRes.ok) {
        const pJson = (await pRes.json()) as {
          data?: Array<{
            id: string;
            name: string;
            access_token: string;
            category?: string;
            followers_count?: number;
            picture?: { data?: { url?: string } };
          }>;
        };
        for (const page of pJson.data ?? []) {
          await supabaseAdmin.from("pages").upsert(
            {
              user_id: context.userId,
              workspace_id: workspaceId,
              connection_id: connRow?.id ?? null,
              fb_page_id: page.id,
              name: page.name,
              category: page.category ?? null,
              picture_url: page.picture?.data?.url ?? null,
              follower_count: page.followers_count ?? 0,
              page_access_token: page.access_token,
            },
            { onConflict: "user_id,fb_page_id" },
          );
        }
      }
    } catch (e) {
      console.warn("Page refresh skipped:", e);
    }

    // 4. Audit
    await supabaseAdmin.from("audit_logs").insert({
      user_id: context.userId,
      event_type: "token_refresh",
      description: "Facebook long-lived token refreshed",
      metadata: { expires_at: expiresAt, scopes: data.granted_scopes, fb_user_id: data.fb_user_id },
    });

    return {
      ok: true as const,
      expires_at: expiresAt,
      seconds_until_expiry: Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000),
    };
  });

export const getFacebookSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FacebookSessionInfo> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("facebook_sessions")
      .select("fb_user_id, expires_at, last_refreshed_at, granted_scopes")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!data) {
      return {
        connected: false,
        fb_user_id: null,
        expires_at: null,
        last_refreshed_at: null,
        granted_scopes: [],
        seconds_until_expiry: null,
        health: "disconnected",
      };
    }
    const secs = data.expires_at
      ? Math.floor((new Date(data.expires_at).getTime() - Date.now()) / 1000)
      : null;
    return {
      connected: true,
      fb_user_id: data.fb_user_id,
      expires_at: data.expires_at,
      last_refreshed_at: data.last_refreshed_at,
      granted_scopes: (data.granted_scopes as string[]) ?? [],
      seconds_until_expiry: secs,
      health: computeHealth(data.expires_at),
    };
  });

export const getFacebookUserAccessToken = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ access_token: string | null; expires_at: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("facebook_sessions")
      .select("access_token, expires_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!data) return { access_token: null, expires_at: null };
    if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
      return { access_token: null, expires_at: data.expires_at };
    }
    return { access_token: data.access_token, expires_at: data.expires_at };
  });

export const disconnectFacebookSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("facebook_sessions").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("audit_logs").insert({
      user_id: context.userId,
      event_type: "facebook_disconnect",
      description: "User disconnected Facebook",
      metadata: {},
    });
    return { ok: true as const };
  });
