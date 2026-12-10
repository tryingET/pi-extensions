import { clearWorkstationProviderCaches } from "../extensions/workstation-inference.ts";

export const CONTRACT_ENV = "PI_WORKSTATION_INFERENCE_CONTRACT";
export const CONTRACT_JSON_ENV = "PI_WORKSTATION_INFERENCE_CONTRACT_JSON";

export function withInlineContract(contract, fn) {
  const oldPath = process.env[CONTRACT_ENV];
  const oldJson = process.env[CONTRACT_JSON_ENV];
  delete process.env[CONTRACT_ENV];
  process.env[CONTRACT_JSON_ENV] = JSON.stringify(contract);
  clearWorkstationProviderCaches();
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      if (oldPath === undefined) delete process.env[CONTRACT_ENV];
      else process.env[CONTRACT_ENV] = oldPath;
      if (oldJson === undefined) delete process.env[CONTRACT_JSON_ENV];
      else process.env[CONTRACT_JSON_ENV] = oldJson;
      clearWorkstationProviderCaches();
    });
}

export function capacityProof() {
  const now = Date.now() / 1000;
  return {
    schema: "soma.capacity/v1",
    source_generated_at: now - 1,
    expires_at: now + 590,
    availability: "available",
    guaranteed: {
      state: "observed",
      context_window: 32768,
      max_output_tokens: 32767,
      max_tokens: 32767,
    },
  };
}

export function contract(overrides = {}) {
  const c = {
    schema_version: 2,
    authority: "workstation/lane-op",
    family: "baseline-text",
    surface: "canonical",
    generated_at: "2000-01-01T00:00:00Z",
    refresh_after_seconds: 1,
    provider_id: "workstation-inference",
    provider_name: "Workstation Inference",
    base_url: "http://127.0.0.1:1200/v1",
    health_url: "http://127.0.0.1:9/health",
    models: [
      {
        pi_model_id: "baseline-text-visible",
        name: "Visible",
        context_window: 32768,
        max_tokens: 16384,
        reasoning: false,
        thinking_format: "qwen-chat-template",
        thinking_level_map: { high: "enabled" },
        input: ["text"],
      },
    ],
    ...overrides,
  };
  if (c.schema_version === 2)
    c.models = c.models.map((m) => ({ ...m, capacity: m.capacity ?? capacityProof() }));
  return c;
}

export function legacyContract(overrides = {}) {
  return contract({
    schema_version: 1,
    surface: "canary",
    models: [{ pi_model_id: "legacy-text-canary", name: "Visible", input: ["text"] }],
    ...overrides,
  });
}

export function inklingContract(overrides = {}) {
  return contract({
    schema_version: 1,
    authority: "workstation/runtime-ownership-scheduler",
    family: "native-multimodal",
    surface: "canary",
    generated_at: new Date().toISOString(),
    base_url: "http://127.0.0.1:1364/v1",
    health_url: "http://127.0.0.1:1364/health",
    models: [
      {
        pi_model_id: "inkling-small-iq2m-canary",
        name: "Inkling",
        upstream_model: "thinkingmachines/Inkling-Small",
        context_window: 32768,
        max_tokens: 512,
        reasoning: false,
        input: ["text", "image"],
        native_input_modalities: ["text", "image", "audio"],
        audio_input: {
          request_format: "openai-chat-input-audio",
          formats: ["wav", "mp3", "flac"],
          max_bytes: 1024,
          max_encoded_bytes: 2048,
          transport: "inline-base64",
          authorization_mode: "external-scheduler-claim-required",
        },
      },
    ],
    ...overrides,
  });
}

export function inklingModel() {
  return {
    id: "inkling-small-iq2m-canary",
    name: "Inkling",
    provider: "workstation-inference",
    api: "workstation-inference",
    baseUrl: "http://127.0.0.1:1364/v1",
    reasoning: false,
    input: ["text", "image"],
    contextWindow: 32768,
    maxTokens: 512,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  };
}

export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
