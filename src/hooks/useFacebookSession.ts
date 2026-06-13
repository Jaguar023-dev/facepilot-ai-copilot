import { useEffect, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  getFacebookSession,
  persistFacebookSession,
  disconnectFacebookSession,
  type FacebookSessionInfo,
} from "@/lib/facebook-session.functions";
import { fbGetLoginStatus, fbLogin, loadFacebookSdk } from "@/lib/facebook-sdk";
import { toast } from "sonner";

const PAGE_SCOPE = [
  "public_profile",
  "email",
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_posts",
  "pages_manage_engagement",
  "pages_manage_metadata",
  "pages_messaging",
  "read_insights",
].join(",");

export function useFacebookSession() {
  const fetchSession = useServerFn(getFacebookSession);
  const persist = useServerFn(persistFacebookSession);
  const disconnect = useServerFn(disconnectFacebookSession);

  const sessionQuery = useQuery<FacebookSessionInfo>({
    queryKey: ["fb-session"],
    queryFn: () => fetchSession(),
    refetchInterval: 60_000, // refresh status every 60s
    staleTime: 30_000,
  });

  const [connecting, setConnecting] = useState(false);

  // Background: on mount, try to refresh from SDK cookie silently when session is expiring.
  useEffect(() => {
    if (!sessionQuery.data) return;
    if (sessionQuery.data.health !== "expiring" && sessionQuery.data.health !== "expired") return;
    let cancelled = false;
    (async () => {
      try {
        await loadFacebookSdk();
        const status = await fbGetLoginStatus();
        if (cancelled) return;
        if (status.status === "connected" && status.authResponse) {
          await persist({
            data: {
              short_token: status.authResponse.accessToken,
              fb_user_id: status.authResponse.userID,
              granted_scopes: sessionQuery.data?.granted_scopes ?? [],
            },
          });
          sessionQuery.refetch();
        }
      } catch (e) {
        console.warn("Silent FB refresh failed", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionQuery.data?.health]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const login = await fbLogin(PAGE_SCOPE);
      if (login.status !== "connected" || !login.authResponse) {
        throw new Error("Facebook login was cancelled");
      }
      await persist({
        data: {
          short_token: login.authResponse.accessToken,
          fb_user_id: login.authResponse.userID,
          granted_scopes: PAGE_SCOPE.split(","),
        },
      });
      toast.success("Facebook connected — token valid for ~60 days");
      await sessionQuery.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Connection failed");
    } finally {
      setConnecting(false);
    }
  }, [persist, sessionQuery]);

  const signOut = useCallback(async () => {
    await disconnect({});
    await sessionQuery.refetch();
    toast.success("Facebook disconnected");
  }, [disconnect, sessionQuery]);

  return {
    session: sessionQuery.data,
    isLoading: sessionQuery.isLoading,
    connecting,
    connect,
    signOut,
    refetch: sessionQuery.refetch,
  };
}
