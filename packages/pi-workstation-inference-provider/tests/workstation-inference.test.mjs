/**
summary: "Tests workstation contract loading, health caching and cancellation, provider registration, commands, and stream failures."
read_when:
  - "Changing workstation inference contracts, health behavior, provider models, lane-op integration, or stream error handling."
*/
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import {
  armAudio,
  clearArmedAudio,
  parseAudioSendArgs,
  readBoundedAudio,
  transformAudioPayload,
} from "../extensions/workstation-audio.ts";
import extension, {
  providerModel,
  resolveContractStatus,
  streamWorkstationInference,
} from "../extensions/workstation-inference.ts";
import {
  __resetWorkstationInferenceCachesForTests,
  primeWorkstationHealth,
  resolveContractForModel,
  workstationHealthStatus,
} from "../extensions/workstation-inference-contract.ts";

import {
  CONTRACT_ENV,
  CONTRACT_JSON_ENV,
  contract,
  inklingContract,
  inklingModel,
  withInlineContract,
} from "./workstation-inference-test-helpers.mjs";

beforeEach(() => {
  __resetWorkstationInferenceCachesForTests();
});

test("stale contracts warn but remain loadable so committed defaults do not disappear", async () => {
  await withInlineContract(contract({ health_url: undefined }), async () => {
    const status = await resolveContractStatus();
    assert.equal(status.status, "ok");
    assert.match(status.detail, /refresh_after_seconds=1/);
  });
});

test("contracts fail closed on non-loopback endpoints or unknown authority", async () => {
  await withInlineContract(contract({ base_url: "https://example.com/v1" }), async () => {
    const status = await resolveContractStatus();
    assert.equal(status.status, "invalid");
    assert.match(status.detail, /loopback/);
  });
  await withInlineContract(contract({ authority: "caller-authored" }), async () => {
    const status = await resolveContractStatus();
    assert.equal(status.status, "invalid");
    assert.match(status.detail, /trusted workstation owner/);
  });
});

test("health checks use a bounded TTL cache and refresh after expiry", async () => {
  const oldFetch = globalThis.fetch;
  const oldTtl = process.env.PI_WORKSTATION_INFERENCE_HEALTH_CACHE_TTL_MS;
  let calls = 0;
  process.env.PI_WORKSTATION_INFERENCE_HEALTH_CACHE_TTL_MS = "50";
  globalThis.fetch = async () => {
    calls += 1;
    return Response.json({ status: "ok" });
  };
  try {
    await withInlineContract(contract(), async () => {
      await resolveContractStatus({ checkHealth: true });
      await resolveContractStatus({ checkHealth: true });
      assert.equal(calls, 1);
      await new Promise((resolve) => setTimeout(resolve, 70));
      await resolveContractStatus({ checkHealth: true });
      assert.equal(calls, 2);
    });
  } finally {
    globalThis.fetch = oldFetch;
    if (oldTtl === undefined) delete process.env.PI_WORKSTATION_INFERENCE_HEALTH_CACHE_TTL_MS;
    else process.env.PI_WORKSTATION_INFERENCE_HEALTH_CACHE_TTL_MS = oldTtl;
  }
});

test("caller cancellation aborts an in-flight health check before its timeout", async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      if (init.signal.aborted) {
        reject(init.signal.reason);
        return;
      }
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
    });
  try {
    await withInlineContract(contract(), async () => {
      const controller = new AbortController();
      const pending = resolveContractStatus({ checkHealth: true, signal: controller.signal });
      controller.abort(new Error("operator cancelled"));
      const status = await pending;
      assert.equal(status.status, "unhealthy");
      assert.match(status.detail, /cancelled by caller/);
    });
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test("providerModel strips thinking controls from visible non-reasoning aliases", () => {
  const model = providerModel(contract().models[0]);
  assert.equal(model.reasoning, false);
  assert.equal(model.thinkingLevelMap, undefined);
  assert.equal(model.compat, undefined);
});

test("default provider registration merges baseline and distinct Inkling canary models", async () => {
  const oldPath = process.env[CONTRACT_ENV];
  const oldJson = process.env[CONTRACT_JSON_ENV];
  const oldRoot = process.env.PI_WORKSTATION_ROOT;
  const root = await mkdtemp(join(tmpdir(), "workstation-provider-"));
  const stateDir = join(root, "phasee", "state");
  const providers = [];
  try {
    await mkdir(stateDir, { recursive: true });
    await writeFile(
      join(stateDir, "workstation-inference-provider.json"),
      JSON.stringify(contract({ generated_at: new Date().toISOString() })),
    );
    await writeFile(
      join(stateDir, "workstation-inference-provider.canary.json"),
      JSON.stringify(
        contract({
          schema_version: 1,
          surface: "canary",
          base_url: "http://127.0.0.1:1334/v1",
          health_url: "http://127.0.0.1:1334/health",
          models: [
            ...contract().models,
            {
              pi_model_id: "baseline-text-mtp-visible",
              name: "MTP visible",
              context_window: 153600,
              max_tokens: 65536,
              reasoning: false,
              input: ["text"],
            },
          ],
        }),
      ),
    );
    await writeFile(
      join(stateDir, "workstation-inference-provider.inkling-canary.json"),
      JSON.stringify(inklingContract()),
    );
    delete process.env[CONTRACT_ENV];
    delete process.env[CONTRACT_JSON_ENV];
    process.env.PI_WORKSTATION_ROOT = root;

    await extension({
      registerCommand() {},
      registerProvider(name, config) {
        providers.push({ name, config });
      },
    });

    assert.equal(providers.length, 1);
    assert.equal(providers[0].config.api, "workstation-inference");
    assert.ok(providers[0].config.models.some((model) => model.id === "baseline-text-mtp-visible"));
    assert.ok(providers[0].config.models.some((model) => model.id === "inkling-small-iq2m-canary"));
  } finally {
    await rm(root, { recursive: true, force: true });
    if (oldPath === undefined) delete process.env[CONTRACT_ENV];
    else process.env[CONTRACT_ENV] = oldPath;
    if (oldJson === undefined) delete process.env[CONTRACT_JSON_ENV];
    else process.env[CONTRACT_JSON_ENV] = oldJson;
    if (oldRoot === undefined) delete process.env.PI_WORKSTATION_ROOT;
    else process.env.PI_WORKSTATION_ROOT = oldRoot;
  }
});

test("status command registers provider after contract appears post-load", async () => {
  const oldPath = process.env[CONTRACT_ENV];
  const oldJson = process.env[CONTRACT_JSON_ENV];
  const oldFetch = globalThis.fetch;
  const oldEmptyKey = process.env.EMPTY_WORKSTATION_TEST_KEY;
  const commands = new Map();
  const providers = [];
  process.env[CONTRACT_ENV] = "/tmp/workstation-inference-provider-test-missing.json";
  delete process.env[CONTRACT_JSON_ENV];
  globalThis.fetch = async () => Response.json({ status: "ok" });
  try {
    await extension({
      registerCommand(name, command) {
        commands.set(name, command);
      },
      registerProvider(name, config) {
        providers.push({ name, config });
      },
    });
    assert.equal(providers.length, 0);
    process.env.EMPTY_WORKSTATION_TEST_KEY = "";
    process.env[CONTRACT_JSON_ENV] = JSON.stringify(
      contract({
        generated_at: new Date().toISOString(),
        api_key_env: "EMPTY_WORKSTATION_TEST_KEY",
      }),
    );
    await commands.get("workstation-inference").handler("status", {
      hasUI: true,
      ui: { notify() {} },
    });
    assert.equal(providers.length, 1);
    assert.equal(providers[0].name, "workstation-inference");
    assert.equal(providers[0].config.apiKey, "workstation-local");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldPath === undefined) delete process.env[CONTRACT_ENV];
    else process.env[CONTRACT_ENV] = oldPath;
    if (oldJson === undefined) delete process.env[CONTRACT_JSON_ENV];
    else process.env[CONTRACT_JSON_ENV] = oldJson;
    if (oldEmptyKey === undefined) delete process.env.EMPTY_WORKSTATION_TEST_KEY;
    else process.env.EMPTY_WORKSTATION_TEST_KEY = oldEmptyKey;
  }
});

test("refresh keeps baseline usable when optional Inkling export is unavailable", async () => {
  const oldPath = process.env[CONTRACT_ENV];
  const oldJson = process.env[CONTRACT_JSON_ENV];
  const oldRoot = process.env.PI_WORKSTATION_ROOT;
  const oldFetch = globalThis.fetch;
  const commands = new Map();
  const providers = [];
  const execCalls = [];
  let notice = "";
  process.env[CONTRACT_ENV] = "/tmp/workstation-inference-provider-test-missing.json";
  process.env.PI_WORKSTATION_ROOT = "/workstation";
  delete process.env[CONTRACT_JSON_ENV];
  globalThis.fetch = async () => Response.json({ status: "ok" });
  try {
    await extension({
      registerCommand(name, command) {
        commands.set(name, command);
      },
      registerProvider(name, config) {
        providers.push({ name, config });
      },
      async exec(command, args, options) {
        execCalls.push({ command, args, options });
        process.env[CONTRACT_JSON_ENV] = JSON.stringify(
          contract({ generated_at: new Date().toISOString() }),
        );
        return args.includes("inkling")
          ? { code: 1, stdout: "", stderr: "Inkling exporter unavailable", killed: false }
          : { code: 0, stdout: '{"result":"ok"}', stderr: "", killed: false };
      },
    });

    await commands.get("workstation-inference").handler("refresh", {
      hasUI: true,
      ui: {
        notify(message) {
          notice = message;
        },
      },
    });

    assert.equal(execCalls.length, 3);
    assert.equal(execCalls[0].command, "python3");
    assert.deepEqual(execCalls[0].args, [
      "scripts/phasee/lane-op.py",
      "provider-contract",
      "baseline-text",
      "--surface",
      "canonical",
      "--write",
    ]);
    assert.deepEqual(execCalls[1].args, [
      "scripts/phasee/lane-op.py",
      "provider-contract",
      "baseline-text",
      "--surface",
      "canary",
      "--write",
    ]);
    assert.deepEqual(execCalls[2].args, [
      "scripts/phasee/lane-op.py",
      "provider-contract",
      "inkling",
      "--surface",
      "canary",
      "--write",
    ]);
    assert.equal(execCalls[0].options.cwd, "/workstation");
    assert.equal(execCalls[1].options.cwd, "/workstation");
    assert.equal(execCalls[2].options.cwd, "/workstation");
    assert.equal(providers.length, 1);
    assert.match(notice, /optional Inkling refresh unavailable/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldPath === undefined) delete process.env[CONTRACT_ENV];
    else process.env[CONTRACT_ENV] = oldPath;
    if (oldJson === undefined) delete process.env[CONTRACT_JSON_ENV];
    else process.env[CONTRACT_JSON_ENV] = oldJson;
    if (oldRoot === undefined) delete process.env.PI_WORKSTATION_ROOT;
    else process.env.PI_WORKSTATION_ROOT = oldRoot;
  }
});

test("lane-status command delegates to lane-op read-only status", async () => {
  const commands = new Map();
  const execCalls = [];
  let notice = "";
  await extension({
    registerCommand(name, command) {
      commands.set(name, command);
    },
    registerProvider() {},
    async exec(command, args, options) {
      execCalls.push({ command, args, options });
      return { code: 0, stdout: '{"status":"ok"}', stderr: "", killed: false };
    },
  });

  await commands.get("workstation-inference").handler("lane-status", {
    hasUI: true,
    ui: {
      notify(message) {
        notice = message;
      },
    },
  });

  assert.equal(execCalls.length, 1);
  assert.deepEqual(execCalls[0].args, [
    "scripts/phasee/lane-op.py",
    "status",
    "baseline-text",
    "--surface",
    "canonical",
  ]);
  assert.equal(notice, '{"status":"ok"}');
});

test("streamWorkstationInference returns an error event when health is bad", async () => {
  const unreachable = await new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
  await withInlineContract(
    contract({ base_url: `http://127.0.0.1:${unreachable}/v1` }),
    async () => {
      const events = [];
      const stream = streamWorkstationInference(
        {
          id: "baseline-text-visible",
          name: "Visible",
          provider: "workstation-inference",
          api: "workstation-inference",
          baseUrl: "http://127.0.0.1:1200/v1",
          reasoning: false,
          input: ["text"],
          contextWindow: 32768,
          maxTokens: 16384,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        },
        { messages: [] },
        { apiKey: "workstation-local" },
      );
      // Stale-while-revalidate health (ADR 2026-08-20, decision 6) lets the
      // ordinary-text request start; the unreachable endpoint surfaces as an
      // error event from the transport instead of a blocking preflight.
      for await (const event of stream) {
        events.push(event);
        if (events.length > 10) break;
      }
      const errorEvent = events.find((event) => event.type === "error");
      assert.ok(
        errorEvent,
        `expected an error event among: ${events.map((e) => e.type).join(",")}`,
      );
      assert.match(errorEvent.errorErrorMessage ?? errorEvent.error?.errorMessage ?? "", /./);
    },
  );
});

test("degraded adapter health propagates without gating ordinary requests", async () => {
  const oldFetch = globalThis.fetch;
  const oldInline = process.env[CONTRACT_JSON_ENV];
  const providers = [];
  try {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: "degraded-side-lanes",
        default_lane: { healthy: true },
        side_lanes: { qwen27b_configi: { healthy: false } },
      }),
    });
    process.env[CONTRACT_JSON_ENV] = JSON.stringify(contract());
    __resetWorkstationInferenceCachesForTests();
    await extension({
      registerCommand() {},
      registerProvider(_name, provider) {
        providers.push(provider);
      },
    });
    assert.equal(providers.length, 1, "degradation must not block provider registration");
    await primeWorkstationHealth();

    const healthStatuses = workstationHealthStatus();
    const degraded = healthStatuses.find((entry) => entry.degraded);
    assert.ok(degraded, `expected a degraded entry among: ${JSON.stringify(healthStatuses)}`);
    assert.match(degraded.degraded, /degraded-side-lanes/);
    assert.equal(degraded.unhealthy, undefined, "degradation is not hard unhealthiness");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldInline === undefined) delete process.env[CONTRACT_JSON_ENV];
    else process.env[CONTRACT_JSON_ENV] = oldInline;
    __resetWorkstationInferenceCachesForTests();
  }
});

test("IW9: known-dead lanes deny their models fast; healthy lanes proceed", async () => {
  const oldFetch = globalThis.fetch;
  const oldInline = process.env[CONTRACT_JSON_ENV];
  try {
    globalThis.fetch = async (input) => {
      const url = String(input instanceof URL ? input : (input?.url ?? input));
      if (url.endsWith("/health")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "degraded-side-lanes",
            adapter: "ok",
            lanes: [
              {
                lane_id: "qwen27b_configi",
                models: ["baseline-text", "baseline-text-visible"],
                healthy: false,
                is_default: true,
                detail: "connection refused",
              },
              {
                lane_id: "qwopus4b_q8_f16",
                models: ["think-small"],
                healthy: true,
                is_default: false,
              },
            ],
          }),
        };
      }
      throw new Error(`unexpected network call: ${url}`);
    };
    process.env[CONTRACT_JSON_ENV] = JSON.stringify(
      contract({
        models: [{ id: "baseline-text" }, { id: "baseline-text-visible" }, { id: "think-small" }],
      }),
    );
    __resetWorkstationInferenceCachesForTests();
    await extension({
      registerCommand() {},
      registerProvider() {},
    });
    await primeWorkstationHealth();

    const dead = resolveContractForModel("baseline-text");
    await assert.rejects(dead, /unhealthy lane qwen27b_configi.*connection refused/u);

    const alive = await resolveContractForModel("think-small");
    assert.equal(alive.model.id, "think-small");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldInline === undefined) delete process.env[CONTRACT_JSON_ENV];
    else process.env[CONTRACT_JSON_ENV] = oldInline;
    __resetWorkstationInferenceCachesForTests();
  }
});

test("ordinary Inkling requests are denied before health or provider network effects", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("network should not be reached");
  };
  try {
    await withInlineContract(inklingContract(), async () => {
      const events = [];
      const stream = streamWorkstationInference(
        inklingModel(),
        { messages: [] },
        { apiKey: "workstation-local" },
      );
      for await (const event of stream) events.push(event);
      assert.equal(events.length, 1);
      assert.equal(events[0].type, "error");
      assert.match(events[0].error.errorMessage, /retired with local-ai-control-plane/);
      assert.equal(fetchCalls, 0);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("audio file guard rejects symlinks, bad magic, and encoded oversize", async () => {
  const root = await mkdtemp(join(tmpdir(), "workstation-audio-"));
  const valid = join(root, "valid.wav");
  const linked = join(root, "linked.wav");
  const bad = join(root, "bad.wav");
  const bytes = Buffer.from("RIFF0000WAVE", "ascii");
  const policy = inklingContract().models[0].audio_input;
  try {
    await writeFile(valid, bytes);
    await symlink(valid, linked);
    await writeFile(bad, Buffer.from("not audio"));
    await assert.rejects(readBoundedAudio(linked, root, policy), /ELOOP|symbolic link/i);
    await assert.rejects(readBoundedAudio(bad, root, policy), /do not match/);
    await assert.rejects(
      readBoundedAudio(valid, root, { ...policy, max_encoded_bytes: 8 }),
      /max_encoded_bytes=8/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("audio payload transformation is exact and rejects model or marker drift", () => {
  const parsed = parseAudioSendArgs('"/tmp/class question.wav" -- What is the pupil asking?');
  assert.equal(parsed.path, "/tmp/class question.wav");
  assert.equal(parsed.prompt, "What is the pupil asking?");
  const attachment = armAudio({
    providerId: "workstation-inference",
    modelId: "inkling-small-iq2m-canary",
    payloadModel: "thinkingmachines/Inkling-Small",
    format: "wav",
    data: Buffer.from("RIFF0000WAVE", "ascii"),
  });
  try {
    const transformed = transformAudioPayload(
      {
        model: "thinkingmachines/Inkling-Small",
        messages: [{ role: "user", content: `${attachment.marker}\nExplain this.` }],
        inherited_hook: true,
      },
      attachment,
    );
    assert.equal(transformed.inherited_hook, true);
    assert.equal(transformed.messages[0].content[0].text, "Explain this.");
    assert.equal(transformed.messages[0].content[1].type, "input_audio");
    assert.equal(transformed.messages[0].content[1].input_audio.format, "wav");
    assert.throws(
      () => transformAudioPayload({ model: "wrong", messages: [] }, attachment),
      /model drifted/,
    );
    assert.throws(
      () =>
        transformAudioPayload(
          {
            model: "thinkingmachines/Inkling-Small",
            messages: [{ role: "user", content: attachment.marker }],
            tools: [{ type: "function" }],
          },
          attachment,
        ),
      /must not contain tools/,
    );
    assert.throws(
      () =>
        transformAudioPayload(
          {
            model: "thinkingmachines/Inkling-Small",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: attachment.marker },
                  { type: "input_audio", input_audio: { data: "extra", format: "wav" } },
                ],
              },
            ],
          },
          attachment,
        ),
      /already contains input_audio/,
    );
    attachment.expiresAt = Date.now() - 1;
    assert.throws(
      () =>
        transformAudioPayload(
          {
            model: "thinkingmachines/Inkling-Small",
            messages: [{ role: "user", content: attachment.marker }],
          },
          attachment,
        ),
      /expired before dispatch/,
    );
  } finally {
    clearArmedAudio(attachment);
  }
});
