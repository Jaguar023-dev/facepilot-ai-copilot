import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Helper for server-side code to capture errors without throwing.
export async function captureServerError(
  source: string,
  err: unknown,
  extra: { userId?: string | null; context?: Record<string, unknown> } = {},
) {
  try {
    const e = err instanceof Error ? err : new Error(String(err));
    await supabaseAdmin.from("error_logs").insert([{
      user_id: extra.userId ?? null,
      source,
      level: "error",
      message: e.message.slice(0, 2000),
      stack: e.stack?.slice(0, 8000) ?? null,
      context: (extra.context ?? {}) as any,
    }] as any);
  } catch {
    // swallow — never let logging crash the caller
  }
}
