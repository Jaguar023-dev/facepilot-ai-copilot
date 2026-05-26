import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface ErrorLogInput {
  source: string;
  message: string;
  level?: "error" | "warning" | "info";
  stack?: string | null;
  url?: string | null;
  context?: Record<string, unknown>;
}

export const logError = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: ErrorLogInput) => d)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await supabaseAdmin.from("error_logs").insert([{
      user_id: userId,
      source: String(data.source ?? "client").slice(0, 200),
      level: data.level ?? "error",
      message: String(data.message ?? "Unknown error").slice(0, 2000),
      stack: data.stack ? String(data.stack).slice(0, 8000) : null,
      url: data.url ?? null,
      context: (data.context ?? {}) as any,
    }] as any);
    return { ok: true };
  });

export const listErrorLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number; source?: string } | undefined) => d ?? {})
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let q = supabase
      .from("error_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));
    if (data.source) q = q.eq("source", data.source);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { logs: rows ?? [] };
  });

export const clearMyErrorLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    await supabaseAdmin.from("error_logs").delete().eq("user_id", userId);
    return { ok: true };
  });

export { captureServerError } from "./errors.server";
