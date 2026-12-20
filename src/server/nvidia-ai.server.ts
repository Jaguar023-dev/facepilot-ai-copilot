// Shared NVIDIA AI helper — server-only.
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export const NVIDIA_MODELS = {
  nemotron: "nvidia/nemotron-3.5-bolt-e4b",
  minimax: "minimaxai/minimax-m3.1-flash",
} as const;

export type NvidiaModel = (typeof NVIDIA_MODELS)[keyof typeof NVIDIA_MODELS];

interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  content: string | Array<Record<string, unknown>>;
}

interface NvidiaAIOptions {
  messages: NvidiaMessage[];
  model?: NvidiaModel;
  jsonMode?: boolean;
  maxTokens?: number;
}

const AI_REQUEST_TIMEOUT_MS = 60_000;

function getSharedApiKey(): string {
  // One NVIDIA account credential is shared by both model endpoints.
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw new Error(
      "NVIDIA_API_KEY is not configured. Configure one NVIDIA API key for both FACEPILOT models.",
    );
  }
  return apiKey;
}

export async function callNvidiaAI(opts: NvidiaAIOptions): Promise<string> {
  const model = opts.model ?? NVIDIA_MODELS.nemotron;
  const apiKey = getSharedApiKey();
  const isNemotron = model === NVIDIA_MODELS.nemotron;
  const body: Record<string, unknown> = {
    model,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? (isNemotron ? 2048 : 4096),
    temperature: 1,
    top_p: 0.95,
    seed: isNemotron ? 42 : 0,
    stream: false,
  };
  if (isNemotron) {
    body.chat_template_kwargs = { enable_thinking: true };
  }
  if (opts.jsonMode) {
    body.response_format = { type: "json_object" };
  }
  return requestChatCompletion(apiKey, body, model);
}

/**
 * Two-model workflow: Nemotron creates the first answer; MiniMax receives
 * the original task plus that answer and returns an independently reviewed
 * final version. If either model is unavailable, the other can still answer.
 */
export async function callNvidiaCollaborativeAI(
  opts: Omit<NvidiaAIOptions, "model">,
): Promise<string> {
  let nemotronDraft: string | undefined;

  try {
    nemotronDraft = await callNvidiaAI({
      ...opts,
      model: NVIDIA_MODELS.nemotron,
    });
  } catch (error) {
    console.error("FACEPILOT Nemotron step unavailable; trying MiniMax:", error);
  }

  if (!nemotronDraft) {
    // Degraded mode: MiniMax handles the original task on its own.
    return callNvidiaAI({
      ...opts,
      model: NVIDIA_MODELS.minimax,
    });
  }

  try {
    const reviewMessages: NvidiaMessage[] = [
      {
        role: "system",
        content:
          "You are the independent quality reviewer and editor in FACEPILOT AI's two-model system. Review the original task and Nemotron's draft for accuracy, completeness, safety, clarity, and compliance with the requested output format. Improve the draft where useful. Do not mention internal model coordination. Return only the final answer. If JSON was requested, return valid JSON only and preserve the requested schema.",
      },
      ...opts.messages,
      { role: "assistant", content: nemotronDraft },
      {
        role: "user",
        content:
          "Independently review and improve the preceding draft against the original instructions. Return the final answer only.",
      },
    ];

    return await callNvidiaAI({
      messages: reviewMessages,
      model: NVIDIA_MODELS.minimax,
      jsonMode: opts.jsonMode,
      maxTokens: opts.maxTokens,
    });
  } catch (error) {
    console.error("FACEPILOT MiniMax review unavailable; using Nemotron draft:", error);
    // Degraded mode: keep the completed Nemotron result if review fails.
    return nemotronDraft;
  }
}

async function requestChatCompletion(
  apiKey: string,
  body: Record<string, unknown>,
  label: string,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(NVIDIA_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const providerMessage = await response.text();
      console.error(`NVIDIA ${label} error:`, response.status, providerMessage);
      if (response.status === 429) {
        throw new Error("NVIDIA rate limit reached. Try again shortly.");
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error(`NVIDIA authentication failed for ${label}.`);
      }
      throw new Error(`NVIDIA request failed (${response.status}) for ${label}.`);
    }

    const json = await response.json();
    const content = json.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content
        .filter(
          (part: unknown) =>
            typeof part === "object" && part !== null && "text" in part,
        )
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
