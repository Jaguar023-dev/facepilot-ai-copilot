import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const discoverTrends = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        region: z.string().min(1).max(64).default("global"),
        count: z.number().min(1).max(20).default(8),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("AI gateway not configured");

    // Pull a sample of the user's pages to bias the discovery.
    const { data: pages } = await supabaseAdmin
      .from("pages")
      .select("name, category")
      .eq("user_id", userId)
      .limit(5);

    const ctx = (pages ?? []).map((p) => `- ${p.name}${p.category ? ` (${p.category})` : ""}`).join("\n");

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You are a real-time social trend analyst for Facebook Pages. Output JSON: { trends: [{ topic, description, category, region, language, velocity (0-5, how fast it's growing), relevance_score (0-1) }] }. Pick fresh, safe, brand-friendly topics. Avoid politics, tragedies, or anything that could put a Page at risk.",
          },
          {
            role: "user",
            content: `Region: ${data.region}\nGenerate ${data.count} trends.\n\nMy Pages:\n${ctx || "(none — use general consumer topics)"}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!aiRes.ok) throw new Error(`Discover failed (${aiRes.status})`);
    const json = await aiRes.json();
    const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as {
      trends?: Array<{
        topic: string;
        description?: string;
        category?: string;
        region?: string;
        language?: string;
        velocity?: number;
        relevance_score?: number;
      }>;
    };
    const trends = parsed.trends ?? [];
    if (!trends.length) return { added: 0 };

    const rows = trends.map((t) => ({
      topic: t.topic.slice(0, 200),
      description: t.description?.slice(0, 1000) ?? null,
      category: t.category?.slice(0, 80) ?? null,
      region: t.region?.slice(0, 64) ?? data.region,
      language: t.language?.slice(0, 16) ?? "en",
      velocity: typeof t.velocity === "number" ? t.velocity : 0,
      relevance_score: typeof t.relevance_score === "number" ? t.relevance_score : 0,
      source: "ai",
    }));

    const { error } = await supabaseAdmin.from("trends").insert(rows);
    if (error) throw new Error(error.message);
    return { added: rows.length };
  });
