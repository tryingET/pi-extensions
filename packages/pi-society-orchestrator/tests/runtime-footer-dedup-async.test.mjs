// summary: "Red-first tests verifying runtime-footer deduplication across ExtensionAPI wrappers and non-blocking session_start."
// read_when:
//   - "Changing runtime-footer registration guards or async Vault health probing."
import assert from "node:assert/strict";
import test from "node:test";
import runtimeFooterExtension from "../extensions/runtime-footer.ts";
import societyOrchestratorExtension from "../extensions/society-orchestrator.ts";

function makeSharedBusPi(sharedEvents) {
  const commands = [];
  const handlers = new Map();
  return {
    commands,
    handlers,
    pi: {
      events: sharedEvents,
      on(name, handler) {
        const list = handlers.get(name) ?? [];
        list.push(handler);
        handlers.set(name, list);
      },
      registerTool() {},
      registerCommand(name, def) {
        commands.push(name);
        void def;
      },
    },
  };
}

test("runtime-footer deduplicates across distinct ExtensionAPI wrappers sharing one Pi EventBus", () => {
  const sharedEvents = {
    on() {
      return () => {};
    },
    emit() {},
  };
  const wrapperA = makeSharedBusPi(sharedEvents);
  const wrapperB = makeSharedBusPi(sharedEvents);

  runtimeFooterExtension(wrapperA.pi);
  societyOrchestratorExtension(wrapperB.pi);

  const allCommands = [...wrapperA.commands, ...wrapperB.commands];
  const cognitiveCount = allCommands.filter((name) => name === "cognitive").length;
  const runtimeStatusCount = allCommands.filter((name) => name === "runtime-status").length;

  assert.equal(cognitiveCount, 1, `expected /cognitive registered once, got ${cognitiveCount}`);
  assert.equal(
    runtimeStatusCount,
    1,
    `expected /runtime-status registered once, got ${runtimeStatusCount}`,
  );
});

test("runtime-footer session_start mounts footer immediately without blocking on Dolt", async () => {
  const handlers = new Map();
  let footerFactory = null;
  const pi = {
    events: {
      on() {
        return () => {};
      },
      emit() {},
    },
    on(name, handler) {
      handlers.set(name, handler);
    },
    registerCommand() {},
  };

  runtimeFooterExtension(pi);
  const startHandler = handlers.get("session_start");
  assert.ok(startHandler, "expected session_start handler");

  const t0 = performance.now();
  await startHandler(
    {},
    {
      cwd: "/tmp",
      hasUI: true,
      ui: {
        notify() {},
        setFooter(factory) {
          footerFactory = factory;
        },
      },
    },
  );
  const elapsedMs = performance.now() - t0;

  assert.ok(typeof footerFactory === "function", "expected setFooter to be mounted immediately");
  assert.ok(
    elapsedMs < 100,
    `expected non-blocking session_start (<100ms), got ${elapsedMs.toFixed(1)}ms`,
  );

  const instance = footerFactory(
    { requestRender() {} },
    { fg: (_color, text) => text },
    { getExtensionStatuses: () => new Map(), getGitBranch: () => null },
  );
  instance.dispose();
});
