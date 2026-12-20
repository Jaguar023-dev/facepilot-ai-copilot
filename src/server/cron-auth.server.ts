import { timingSafeEqual } from "node:crypto";

export function authorizeCron(request: Request): Response | null {
  const expected = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

  if (!expected || !provided) {
    return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  const valid = expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes);
  return valid ? null : new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
}
