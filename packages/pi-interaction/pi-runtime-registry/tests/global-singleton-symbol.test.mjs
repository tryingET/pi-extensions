import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";

const REGISTRY_URL = pathToFileURL(
  new URL("../src/runtimeRegistry.js", import.meta.url).pathname,
).href;

test("getGlobalRuntimeRegistry shares one Symbol.for singleton across duplicate ESM module instances", async () => {
  const modA = await import(`${REGISTRY_URL}?instance=a-${Date.now()}`);
  const modB = await import(`${REGISTRY_URL}?instance=b-${Date.now()}`);

  modA.resetGlobalRuntimeRegistry();
  const regA = modA.getGlobalRuntimeRegistry();
  regA.register("owner-a", "rt-1", { ok: true }, [{ id: "cap:one" }]);

  const regB = modB.getGlobalRuntimeRegistry();
  assert.equal(regA, regB, "duplicate module loads must share the same global runtime registry");
  assert.equal(regB.get("owner-a", "rt-1")?.instance?.ok, true);

  modB.resetGlobalRuntimeRegistry();
  assert.equal(modA.getGlobalRuntimeRegistry().list().length, 0);
});
