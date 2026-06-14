import { useEffect, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface ActivePage {
  id: string;
  fb_page_id: string;
  name: string;
  page_access_token: string | null;
  picture_url: string | null;
}

const LS_KEY = "facepilot:active_fb_page_id";

function readUrlParam(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("page");
}

function writeLs(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(LS_KEY, id);
  else localStorage.removeItem(LS_KEY);
}

export function useActivePage() {
  const { user } = useAuth();

  const pagesQuery = useQuery<ActivePage[]>({
    queryKey: ["pages-list", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pages")
        .select("id, fb_page_id, name, page_access_token, picture_url")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ActivePage[];
    },
  });

  const [activeFbPageId, setActiveFbPageId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return readUrlParam() ?? localStorage.getItem(LS_KEY);
  });

  // Default to first page when nothing selected.
  useEffect(() => {
    if (!pagesQuery.data?.length) return;
    if (activeFbPageId && pagesQuery.data.find((p) => p.fb_page_id === activeFbPageId)) return;
    setActiveFbPageId(pagesQuery.data[0].fb_page_id);
  }, [pagesQuery.data, activeFbPageId]);

  const setActive = useCallback((fbPageId: string) => {
    setActiveFbPageId(fbPageId);
    writeLs(fbPageId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("page", fbPageId);
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  const activePage = pagesQuery.data?.find((p) => p.fb_page_id === activeFbPageId) ?? null;

  return {
    pages: pagesQuery.data ?? [],
    loading: pagesQuery.isLoading,
    activePage,
    activeFbPageId,
    setActive,
    refetchPages: pagesQuery.refetch,
  };
}
