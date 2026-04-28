import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const draftSchema = z.object({
  topic: z.string().min(1).max(2000),
  tone: z.string().min(1).max(500),
  language: z.string().min(1).max(100),
});

export const draftPost = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => draftSchema.parse(input))
  .handler(async ({ data }) => {
    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) {
      throw new Error("AI gateway not configured");
    }

    const systemPrompt = `You are FACEPILOT AI, an expert Facebook Page social media copilot. You draft posts that are on-brand, safe, compliant with Meta policies, and likely to engage. You always respond as a single JSON object with these keys: content (the post text in the requested language), reasoning (one sentence on why this post will perform), risk (one of: low, medium, high), predictedEngagement (a short estimate like "High — 4-6% engagement rate"). Never include hate speech, misinformation, or sensitive political content.`;

    const userPrompt = `Topic: ${data.topic}\nTone: ${data.tone}\nLanguage: ${data.language}\n\nDraft a single Facebook post.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("AI gateway error:", response.status, text);
      if (response.status === 429) throw new Error("Rate limit reached. Try again in a moment.");
      if (response.status === 402) throw new Error("AI credits exhausted. Add credits in workspace settings.");
      throw new Error(`AI request failed (${response.status})`);
    }

    const json = await response.json();
    const raw = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: { content?: string; reasoning?: string; risk?: string; predictedEngagement?: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { content: raw };
    }

    return {
      content: parsed.content ?? "Could not generate content.",
      reasoning: parsed.reasoning ?? "Based on tone and topic provided.",
      risk: parsed.risk ?? "low",
      predictedEngagement: parsed.predictedEngagement ?? "Moderate",
    };
  });
