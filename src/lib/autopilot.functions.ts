import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const upsertSchema = z.object({
  pageId: z.string().uuid(),
  topic: z.string().min(3).max(2000),
  tone: z.string().min(1).max(500),
  language: z.string().min(1).max(100),
  intervalMinutes: z.number().int().min(5).max(10080),
  enabled: z.boolean(),
});

export const upsertAutopilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => upsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const userId = context.userId;

    // Verify the page belongs to this user
    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("id")
      .eq("id", data.pageId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!page) throw new Error("Page not found");

    const nextRun = new Date(Date.now() + data.intervalMinutes * 60_000).toISOString();

    const { data: existing } = await supabaseAdmin
      .from("autopilot_configs")
      .select("id, next_run_at, interval_minutes")
      .eq("page_id", data.pageId)
      .maybeSingle();

    if (existing) {
      const intervalChanged = existing.interval_minutes !== data.intervalMinutes;
      const { error } = await supabaseAdmin
        .from("autopilot_configs")
        .update({
          topic: data.topic,
          tone: data.tone,
          language: data.language,
          interval_minutes: data.intervalMinutes,
          enabled: data.enabled,
          next_run_at: intervalChanged ? nextRun : existing.next_run_at,
        })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("autopilot_configs").insert({
        user_id: userId,
        page_id: data.pageId,
        topic: data.topic,
        tone: data.tone,
        language: data.language,
        interval_minutes: data.intervalMinutes,
        enabled: data.enabled,
        next_run_at: nextRun,
      });
      if (error) throw new Error(error.message);
    }

    return { ok: true };
  });

export const listAutopilot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("autopilot_configs")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { configs: data ?? [] };
  });

export const deleteAutopilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("autopilot_configs")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
