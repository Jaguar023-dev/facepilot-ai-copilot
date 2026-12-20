// Shared NVIDIA AI helper — server-only
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
export const NVIDIA_MODELS = {
  nemotron: "nvidia/nemotron-3.5-bolt-e4b",
  minimax: "minimaxai/minimax-m3.1-flash",
} as const;

export type NvidiaModel = (typeof NVIDIA_MODELS)[keyof typeof NVIDIA_MODELS];

const DEFAULT_MODEL: NvidiaModel = NVIDIA_MODELS.nemotron;
const AI_REQUEST_TIMEOUT_MS = 60_000;

interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  // Supports plain text and provider-compatible multimodal content blocks.
  content: string | Array<Record<string, unknown>>;
}

interface NvidiaAIOptions {
  messages: NvidiaMessage[];
  model?: NvidiaModel;
  jsonMode?: boolean;
  maxTokens?: number;
}

function getApiKey(model: NvidiaModel): string {
  const apiKey =
    model === NVIDIA_MODELS.minimax
      ? process.env.NVIDIA_MINIMAX_API_KEY
      : process.env.NVIDIA_NEMOTRON_API_KEY;

  if (!apiKey) {
    const variable =
      model === NVIDIA_MODELS.minimax
        ? "NVIDIA_MINIMAX_API_KEY"
        : "NVIDIA_NEMOTRON_API_KEY";
    throw new Error(`${variable} is not configured.`);
  }
  return apiKey;
}

export async function callNvidiaAI(opts: NvidiaAIOptions): Promise<string> {
  const model = opts.model ?? DEFAULT_MODEL;
  const apiKey = getApiKey(model);
  const body: Record<string, unknown> = {
    model,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? 1024,
    temperature: 0.7,
    stream: false,
  };
  if (opts.jsonMode) body.response_format = { type: "json_object" };
  return requestChatCompletion(NVIDIA_API_URL, apiKey, body, model);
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
      console.error(`NVIDIA ${label} error:`, response.status, text);
      if (response.status === 429) throw new Error("NVIDIA rate limit reached. Try again shortly.");
      if (response.status === 401) throw new Error(`NVIDIA credentials for ${label} are invalid.`);
      throw new Error(`NVIDIA request failed (${response.status}) for ${label}.`);
    }

    const json = await response.json();
    const content = json.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content
        .filter((part: unknown) => typeof part === "object" && part !== null && "text" in part)
        .map((part: { text?: unknown }) => part.text)
        .filter((part: unknown): part is string => typeof part === "string")
        .join("\n");
      if (text.trim()) return text;
    }
    throw new Error(`NVIDIA ${label} returned an empty response.`);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`NVIDIA ${label} request timed out.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
