// NVIDIA AI helper — server-only.
// Each selected NVIDIA model has its own server-side Bearer authorization token.
// Never expose this module or its credentials to browser code.
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export const NVIDIA_MODELS = {
  nemotron: "nvidia/nemotron-3.5-bolt-e4b",
  minimax: "minimaxai/minimax-m3.1-flash",
} as const;

export type NvidiaModel = (typeof NVIDIA_MODELS)[keyof typeof NVIDIA_MODELS];

interface NvidiaMessage {
  role: "system" | "user" | "assistant";
  // Array content preserves OpenAI-compatible multimodal parts, including image_url.
  content: string | Array<Record<string, unknown>>;
}

interface NvidiaAIOptions {
  messages: NvidiaMessage[];
  model?: NvidiaModel;
  jsonMode?: boolean;
  maxTokens?: number;
}

const AI_REQUEST_TIMEOUT_MS = 120_000;

function getModelBearerToken(model: NvidiaModel): string {
  const variable =
    model === NVIDIA_MODELS.nemotron
      ? "NVIDIA_NEMOTRON_BEARER_TOKEN"
      : "NVIDIA_MINIMAX_BEARER_TOKEN";
  const bearerToken = process.env[variable];
  if (!bearerToken) {
    throw new Error(
      `${variable} is not configured. Add this model's NVIDIA credential to the FACEPILOT server environment.`,
    );
  }
  return bearerToken;
}

function extractText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter(
      (part: unknown) =>
        typeof part === "object" &&
        part !== null &&
        "text" in part,
    )
    .map((part: { text?: unknown }) => part.text)
    .filter((part: unknown): part is string => typeof part === "string")
    .join("\n");
}

export async function callNvidiaAI(opts: NvidiaAIOptions): Promise<string> {
  const model = opts.model ?? NVIDIA_MODELS.nemotron;
  const bearerToken = getModelBearerToken(model);
  const isNemotron = model === NVIDIA_MODELS.nemotron;

  const body: Record<string, unknown> = {
    model,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? (isNemotron ? 1024 : 16384),
    temperature: 1,
    top_p: 0.95,
    seed: isNemotron ? 42 : 0,
    stream: true,
    parallel_tool_calls: isNemotron,
  };

  if (isNemotron) {
    body.chat_template_kwargs = { enable_thinking: true };
    body.skip_special_tokens = false;
  }
  if (opts.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  return requestChatCompletion(bearerToken, body, model);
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
    return nemotronDraft;
  }
}

async function requestChatCompletion(
  bearerToken: string,
  body: Record<string, unknown>,
  label: string,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(NVIDIA_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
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

    const contentType = response.headers.get("content-type") ?? "";
    // Accept a normal JSON response too, so the adapter remains compatible
    // with gateways that ignore stream=true and return a completed response.
    if (contentType.includes("application/json")) {
      const json = await response.json();
      const content = extractText(json.choices?.[0]?.message?.content);
      if (content.trim()) return content;
      throw new Error(`NVIDIA ${label} returned an empty response.`);
    }

    if (!response.body) {
      throw new Error(`NVIDIA ${label} returned no response stream.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let answer = "";
    let streamError: string | undefined;

    const processEvent = (event: string) => {
      const data = event
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      if (!data || data === "[DONE]") return;

      let payload: any;
      try {
        payload = JSON.parse(data);
      } catch {
        return;
      }
      if (payload.error) {
        streamError =
          typeof payload.error === "string"
            ? payload.error
            : payload.error.message ?? "Unknown NVIDIA streaming error";
        return;
      }

      const delta = payload.choices?.[0]?.delta?.content;
      const message = payload.choices?.[0]?.message?.content;
      const piece = extractText(delta ?? message);
      if (piece) answer += piece;
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          processEvent(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) processEvent(buffer);
    } finally {
      reader.releaseLock();
    }

    if (streamError) throw new Error(`NVIDIA ${label} stream failed: ${streamError}`);
    if (answer.trim()) return answer;
    throw new Error(`NVIDIA ${label} returned an empty streamed response.`);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`NVIDIA ${label} request timed out.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
