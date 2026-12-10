import {
  type Api,
  type AssistantMessageEventStream,
  createAssistantMessageEventStream,
  type Model,
  type SimpleStreamOptions,
  streamSimpleOpenAICompletions,
  type TranscriptContext,
} from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { latestUserAudioMarker } from "./workstation-audio.ts";
import { capacityFetch } from "./workstation-capacity-dispatch.ts";
import {
  contractApiKey,
  DEFAULT_PROVIDER_ID,
  INKLING_CANARY_MODEL_ID,
  normalizeBaseUrl,
  providerModel,
  resolveContractForModel,
} from "./workstation-inference-contract.ts";

/**
 * The audio lane takes no tools. Pi >= 0.86 hands a provider a transcript whose system
 * messages declare the tools, so they are removed from the outgoing payload, the boundary
 * this provider owns, not from the host's context. The fields are omitted, not emptied:
 * pi-ai >= 1.5.1 sends no `tools` field either, since vLLM >= 0.20 rejects `tools: []`.
 */
export function withoutAudioTools(payload: unknown): unknown {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return payload;
  const {
    tools,
    tool_choice: choice,
    parallel_tool_calls: parallel,
    ...rest
  } = payload as Record<string, unknown>;
  if (tools === undefined && choice === undefined && parallel === undefined) return payload;
  return rest;
}

function errorEvent(model: Model<Api>, message: string) {
  return {
    type: "error" as const,
    reason: "error" as const,
    error: {
      role: "assistant" as const,
      content: [],
      api: model.api,
      provider: model.provider,
      model: model.id,
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "error" as const,
      errorMessage: message,
      timestamp: Date.now(),
    },
  };
}

export function streamWorkstationInference(
  model: Model<Api>,
  context: TranscriptContext,
  options?: SimpleStreamOptions,
  _pi?: ExtensionAPI,
): AssistantMessageEventStream {
  const stream = createAssistantMessageEventStream();
  const latestMarker = latestUserAudioMarker(context.messages);

  if (model.id === INKLING_CANARY_MODEL_ID) {
    queueMicrotask(() => {
      stream.push(
        errorEvent(
          model,
          "Inkling canary audio dispatch was retired with local-ai-control-plane; use soma :1200",
        ),
      );
      stream.end();
    });
    return stream;
  }

  (async () => {
    try {
      if (latestMarker !== undefined) {
        throw new Error("audio attachment is unavailable or ambiguous; automatic replay denied");
      }
      const selected = await resolveContractForModel(model.id, {
        healthMode: "background",
        signal: (options as (SimpleStreamOptions & { signal?: AbortSignal }) | undefined)?.signal,
      });
      const providerId = selected.contract.provider_id ?? DEFAULT_PROVIDER_ID;
      if (
        "capacity" in selected.model &&
        (model.provider !== providerId || model.api !== "workstation-inference")
      )
        throw new Error("capacity dispatch requires the exact registered provider/API identity");
      // baseline-text contracts export adapter aliases, not backend request ids.
      // Keep that route so workstation applies visible/off defaults and effort
      // budgets. upstream_model is provenance there; other contract families
      // still require their exact upstream identity.
      const payloadModel =
        selected.contract.family === "baseline-text"
          ? model.id
          : (selected.model.upstream_model ?? model.id);

      const innerModel = {
        ...model,
        id: payloadModel,
        api: "openai-completions",
        baseUrl: normalizeBaseUrl(selected.contract.base_url),
        ...("capacity" in selected.model
          ? {
              contextWindow: providerModel(selected.model).contextWindow,
              maxTokens: providerModel(selected.model).maxTokens,
            }
          : {}),
        compat: providerModel(selected.model).compat,
      } as Model<"openai-completions">;
      const inheritedOnPayload = options?.onPayload;
      const governedFetch =
        "capacity" in selected.model ? capacityFetch(selected, options?.fetch) : options?.fetch;
      const inner = streamSimpleOpenAICompletions(innerModel, context, {
        ...options,
        apiKey: contractApiKey(selected.contract),
        fetch: governedFetch,
        onPayload:
          "capacity" in selected.model
            ? async (payload, callbackModel) => {
                const inherited = await inheritedOnPayload?.(payload, callbackModel);
                if (
                  callbackModel.id !== payloadModel ||
                  callbackModel.baseUrl !== normalizeBaseUrl(selected.contract.base_url) ||
                  callbackModel.api !== "openai-completions" ||
                  callbackModel.provider !== providerId
                )
                  throw new Error("capacity payload hook mutated the contract route");
                return inherited ?? payload;
              }
            : inheritedOnPayload,
      });
      for await (const event of inner) {
        stream.push(event);
      }
      stream.end();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      stream.push(errorEvent(model, detail));
      stream.end();
    }
  })();

  return stream;
}
