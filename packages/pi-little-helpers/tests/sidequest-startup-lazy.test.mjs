import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createMetaUsageLedgerExtension } from "../extensions/meta-usage-ledger.ts";
import { createFreshHandoffExecutor } from "../extensions/sidequestFreshHandoff.ts";

const FRESH_HANDOFF_SOURCE = readFileSync(
  new URL("../extensions/sidequestFreshHandoff.ts", import.meta.url),
  "utf8",
);

test("sidequestFreshHandoff does not statically value-import pi-session-compaction handoff-generation at boot", () => {
  assert.doesNotMatch(
    FRESH_HANDOFF_SOURCE,
    /import\s*\{[^}]*\bgenerateSessionCompactionHandoffPrompt\b[^}]*\}\s*from\s*["']@tryinget\/pi-session-compaction\/handoff-generation["']/,
    "handoff-generation must be lazy-imported on demand so sidequest boot does not load a second unbundled pi-coding-agent",
  );
  assert.match(
    FRESH_HANDOFF_SOURCE,
    /await import\(["']@tryinget\/pi-session-compaction\/handoff-generation["']\)/,
  );
  assert.equal(typeof createFreshHandoffExecutor, "function");
});

test("meta-usage-ledger skips non-meta messages before calling recordMeta", () => {
  const seen = [];
  const handlers = new Map();
  const ext = createMetaUsageLedgerExtension((msg) => {
    seen.push(msg);
  });
  ext({
    on(name, handler) {
      handlers.set(name, handler);
    },
  });
  const onMessageEnd = handlers.get("message_end");
  assert.ok(onMessageEnd);
  onMessageEnd({ message: { role: "assistant", provider: "openai-codex" } });
  onMessageEnd({ message: { role: "user", provider: "meta" } });
  assert.equal(seen.length, 0, "non-meta or non-assistant messages must short-circuit");
  onMessageEnd({ message: { role: "assistant", provider: "meta", model: "muse-wonder-1.0" } });
  assert.equal(seen.length, 1);
});
