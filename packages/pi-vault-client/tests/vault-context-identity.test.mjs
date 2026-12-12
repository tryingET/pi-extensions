// summary: "Red-first test verifying pi-vault-client context handler preserves message reference equality when no markers exist."
// read_when:
//   - "Changing vaultCommands context filtering or sameMessages fast-path preservation."
import assert from "node:assert/strict";
import test from "node:test";
import { registerVaultCommands } from "../src/vaultCommands.js";

test("context handler preserves exact message and array references when no prepared-execution marker matches", async () => {
  const handlers = new Map();
  const pi = {
    on(name, fn) {
      handlers.set(name, fn);
    },
    registerCommand() {},
  };
  const runtime = {
    checkSchemaCompatibilityDetailed: () => ({ ok: true }),
    resolveCurrentCompanyContext: () => ({ company: "softwareco", source: "env" }),
  };
  const receipts = {
    finalizePreparedExecution: () => ({ status: "no-match" }),
  };

  registerVaultCommands(pi, runtime, receipts);

  const contextHandler = handlers.get("context");
  assert.ok(contextHandler, "expected context handler to be registered");

  const stringMsg = { role: "user", content: "plain user prompt without markers" };
  const arrayItem = { type: "text", text: "plain block text" };
  const arrayMsg = { role: "user", content: [arrayItem] };
  const assistantMsg = { role: "assistant", content: "reply" };
  const messages = [stringMsg, arrayMsg, assistantMsg];

  const result = await contextHandler({ messages });
  if (result !== undefined) {
    assert.equal(
      result.messages,
      messages,
      "must return exact same messages array reference when unchanged",
    );
    assert.equal(
      result.messages[0],
      stringMsg,
      "must preserve string-content user message reference",
    );
    assert.equal(
      result.messages[1],
      arrayMsg,
      "must preserve array-content user message reference",
    );
    assert.equal(result.messages[1].content[0], arrayItem, "must preserve text block reference");
  }
});
