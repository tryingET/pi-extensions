// summary: "An audio dispatch sends no tools, whatever the host's transcript declares (Pi >= 0.86 puts tools in system messages)."
// read_when:
//   - "Changing how the audio path removes tools, or after a Pi host upgrade that changes the provider context."

import assert from "node:assert/strict";
import { test } from "node:test";
import { withoutAudioTools } from "../extensions/workstation-inference-stream.ts";

test("withoutAudioTools omits the tool fields instead of sending an empty list (vLLM >= 0.20 rejects tools: [])", () => {
  const tool = { type: "function", function: { name: "read", parameters: { type: "object" } } };
  const payload = {
    model: "m",
    messages: [],
    tools: [tool],
    tool_choice: "auto",
    parallel_tool_calls: true,
  };
  assert.deepEqual(withoutAudioTools(payload), { model: "m", messages: [] });
  assert.deepEqual(withoutAudioTools({ model: "m", tools: [] }), { model: "m" });
  // Nothing to strip: the payload passes through unchanged, by identity.
  const plain = { model: "m", messages: [] };
  assert.equal(withoutAudioTools(plain), plain);
  assert.equal(withoutAudioTools(null), null);
});
