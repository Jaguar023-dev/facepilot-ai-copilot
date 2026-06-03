import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPageInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getMetaCredsForWorkspace, fetchPageInsights } = await import("@/server/meta.helpers");
    const userId = context.userId;

    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("id, name, fb_page_id, page_access_token, workspace_id, user_id")
      .eq("id", data.pageId)
      .maybeSingle();
    if (!page || page.user_id !== userId) throw new Error("Not found");
    if (!page.page_access_token) throw new Error("Page not connected");
    const creds = await getMetaCredsForWorkspace(page.workspace_id ?? "");
    if (!creds) throw new Error("Meta credentials not configured");

    const insights = await fetchPageInsights(
      creds,
      page.fb_page_id,
      page.page_access_token,
      ["page_impressions", "page_post_engagements", "page_fans", "page_views_total"],
      "day",
    );

    // Flatten to a simple shape for the UI.
    const series = insights.map((m) => ({
      name: m.name,
      title: m.title ?? m.name,
      points: (m.values ?? [])
        .map((v) => ({
          end_time: v.end_time ?? "",
          value: typeof v.value === "number" ? v.value : 0,
        }))
        .filter((p) => p.end_time),
    }));

    return { pageName: page.name, series, requiresApproval: insights.length === 0 };
  });
