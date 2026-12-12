// summary: "Red-first test verifying workstation-inference factory + immediate session_start primes health once."
// read_when:
//   - "Changing workstation-inference startup health priming or session_start reconciliation."
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import installed from "../extensions/workstation-inference.ts";
import { __resetWorkstationInferenceCachesForTests as reset } from "../extensions/workstation-inference-contract.ts";

const template = JSON.parse(
  await readFile(
    new URL("../examples/workstation-inference-provider.capacity-v2.example.json", import.meta.url),
    "utf8",
  ),
);
const keys = [
  "PI_WORKSTATION_INFERENCE_CONTRACT",
  "PI_WORKSTATION_INFERENCE_CONTRACT_JSON",
  "PI_WORKSTATION_INFERENCE_CANARY_CONTRACT",
  "PI_WORKSTATION_INFERENCE_INKLING_CONTRACT",
  "PI_WORKSTATION_ROOT",
];

test("factory followed by immediate session_start does not fire duplicate localhost health probes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ws-dedup-"));
  const previous = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const origFetch = globalThis.fetch;
  const fetchUrls = [];
  globalThis.fetch = async (url) => {
    fetchUrls.push(String(url));
    return Response.json({ status: "ok" });
  };

  for (const k of keys) delete process.env[k];
  process.env.PI_WORKSTATION_ROOT = dir;
  process.env.PI_WORKSTATION_INFERENCE_CONTRACT = join(dir, "primary.json");
  reset();

  try {
    const c = structuredClone(template);
    c.generated_at = new Date().toISOString();
    c.models[0].capacity.source_generated_at = Date.now() / 1000 - 1;
    c.models[0].capacity.expires_at = Date.now() / 1000 + 590;
    await writeFile(process.env.PI_WORKSTATION_INFERENCE_CONTRACT, JSON.stringify(c));

    const starts = [];
    const api = {
      registerProvider() {},
      unregisterProvider() {},
      on(event, handler) {
        if (event === "session_start") starts.push(handler);
      },
      registerCommand() {},
    };

    await installed(api);
    await new Promise((r) => setTimeout(r, 20));
    const afterFactoryCount = fetchUrls.length;
    assert.equal(
      afterFactoryCount,
      1,
      `expected 1 health probe at factory, got ${afterFactoryCount}`,
    );

    for (const h of starts) await h({}, {});
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(
      fetchUrls.length,
      afterFactoryCount,
      `session_start fired duplicate health probes (${fetchUrls.length} vs ${afterFactoryCount})`,
    );
  } finally {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    reset();
    await rm(dir, { recursive: true, force: true });
  }
});
