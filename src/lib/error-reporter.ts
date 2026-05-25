// Client-side error reporter. Sends errors to the logError server fn.
// Safe to call even when unauthenticated (will silently no-op on 401).
import { logError } from "@/server/errors.functions";

let installed = false;

export async function reportError(
  source: string,
  err: unknown,
  context: Record<string, unknown> = {},
) {
  try {
    const e = err instanceof Error ? err : new Error(String(err));
    await logError({
      data: {
        source,
        message: e.message || "Unknown error",
        stack: e.stack ?? null,
        url: typeof window !== "undefined" ? window.location.href : null,
        context,
      },
    });
  } catch {
    // never throw from reporter
  }
}

export function installGlobalErrorHandlers() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (event) => {
    void reportError("window.error", event.error ?? event.message, {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    void reportError("unhandledrejection", event.reason, {});
  });
}
