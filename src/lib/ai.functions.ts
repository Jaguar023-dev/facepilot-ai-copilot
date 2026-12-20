import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callNvidiaAI, NVIDIA_MODELS } from "@/server/nvidia-ai.server";

const draftSchema = z.object({
  topic: z.string().min(1).max(2000),
  tone: z.string().min(1).max(500),
  language: z.string().min(1).max(100),
});

export const draftPost = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => draftSchema.parse(input))
  .handler(async ({ data }) => {
    const systemPrompt = `You are FACEPILOT AI, an expert Facebook Page social media copilot. You draft posts that are on-brand, safe, compliant with Meta policies, and likely to engage. You always respond as a single JSON object with these keys: content (the post text in the requested language), reasoning (one sentence on why this post will perform), risk (one of: low, medium, high), predictedEngagement (a short estimate like "High — 4-6% engagement rate"). Never include hate speech, misinformation, or sensitive political content.`;

    const userPrompt = `Topic: ${data.topic}\nTone: ${data.tone}\nLanguage: ${data.language}\n\nDraft a single Facebook post.`;

    const raw = await callNvidiaAI({
      model: NVIDIA_MODELS.nemotron,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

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
