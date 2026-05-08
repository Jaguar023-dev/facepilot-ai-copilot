// Shared NVIDIA AI helper — server-only
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const LOVABLE_AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "meta/llama-3.1-8b-instruct";
const FALLBACK_MODEL = "google/gemini-2.5-flash";
const AI_REQUEST_TIMEOUT_MS = 20_000;

interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface NvidiaAIOptions {
  messages: NvidiaMessage[];
  model?: string;
  jsonMode?: boolean;
  maxTokens?: number;
}

export async function callNvidiaAI(opts: NvidiaAIOptions): Promise<string> {
  const body: Record<string, unknown> = {
    model: opts.model ?? DEFAULT_MODEL,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? 1024,
    temperature: 0.7,
  };

  if (opts.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const nvidiaApiKey = process.env.NVIDIA_API_KEY;
  if (nvidiaApiKey) {
    try {
      return await requestChatCompletion(NVIDIA_API_URL, nvidiaApiKey, body, "NVIDIA AI");
    } catch (error) {
      console.error("NVIDIA AI failed, trying fallback model:", error);
    }
  } else {
    console.error("NVIDIA_API_KEY is not configured, trying fallback model.");
  }

  const lovableApiKey = process.env.LOVABLE_API_KEY;
  if (!lovableApiKey) {
    throw new Error("AI service is not configured.");
  }

  return requestChatCompletion(
    LOVABLE_AI_URL,
    lovableApiKey,
    { ...body, model: FALLBACK_MODEL },
    "AI fallback",
  );
}

async function requestChatCompletion(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
  label: string,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`${label} error:`, response.status, text);
      if (response.status === 429) throw new Error("Rate limit reached. Try again in a moment.");
      if (response.status === 401) throw new Error(`${label} API key is invalid.`);
      throw new Error(`${label} request failed (${response.status})`);
    }

    const json = await response.json();
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error(`${label} returned an empty response.`);
    }
    return content;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`${label} request timed out.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
