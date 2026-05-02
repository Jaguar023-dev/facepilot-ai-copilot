// Shared NVIDIA AI helper — server-only
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const DEFAULT_MODEL = "nvidia/llama-3.1-nemotron-70b-instruct";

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
  const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
  if (!NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured");
  }

  const body: Record<string, unknown> = {
    model: opts.model ?? DEFAULT_MODEL,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? 1024,
    temperature: 0.7,
  };

  const response = await fetch(NVIDIA_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${NVIDIA_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    console.error("NVIDIA AI error:", response.status, text);
    if (response.status === 429) throw new Error("Rate limit reached. Try again in a moment.");
    if (response.status === 401) throw new Error("NVIDIA API key is invalid.");
    throw new Error(`NVIDIA AI request failed (${response.status})`);
  }

  const json = await response.json();
  return json.choices?.[0]?.message?.content ?? "";
}
