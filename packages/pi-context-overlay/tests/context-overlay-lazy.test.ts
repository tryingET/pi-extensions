// ---
// summary: "Red-first tests proving context-overlay skips eager cloning and session sync while closed."
// read_when:
//   - "Changing context-overlay lazy hook behavior or subscriber gating."
// ---
import assert from "node:assert/strict";
import test from "node:test";
import contextOverlayExtension from "../extensions/context-overlay.ts";

test("context-overlay skips session_start and per-turn context cloning while /c overlay is closed", () => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const pi = {
    on(event: string, handler: (...args: unknown[]) => unknown) {
      handlers.set(event, handler);
    },
    registerCommand() {},
  };

  contextOverlayExtension(pi as never);

  let getEntriesCalls = 0;
  let getUsageCalls = 0;
  const ctx = {
    sessionManager: {
      getEntries() {
        getEntriesCalls += 1;
        return [];
      },
      getLeafId() {
        return null;
      },
    },
    getSystemPrompt() {
      return "sys";
    },
    getContextUsage() {
      getUsageCalls += 1;
      return { tokens: 100, contextWindow: 1000, percent: 10 };
    },
  };

  // Non-cloneable sentinel throws if structuredClone(messages) is called while overlay is closed!
  const uncloneableSentinel = [{ role: "user", content: "hi", fn: () => {} }];

  handlers.get("session_start")?.({}, ctx);
  handlers.get("before_agent_start")?.({ systemPrompt: "sys2" }, ctx);
  assert.doesNotThrow(
    () => handlers.get("context")?.({ messages: uncloneableSentinel }, ctx),
    "context handler must not call structuredClone(messages) when /c overlay is closed",
  );
  handlers.get("turn_end")?.({}, ctx);

  assert.equal(
    getEntriesCalls,
    0,
    "session_start must not rebuild session context while overlay is closed",
  );
  assert.equal(getUsageCalls, 0, "per-turn hooks must not query usage while overlay is closed");
});
