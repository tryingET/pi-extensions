import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { registerLoopContinuity } from "../../src/loops/continuity.ts";

test("current branch and exact checkpoint required, advisory only, no stale projection", () => {
  const cp = {
    cwd: "/test",
    runId: "loop",
    objective: "resume",
    phases: ["a"],
    status: "running",
    attempts: [{ phase: "a", status: "error", effectDisposition: "effect_indeterminate" }],
  };
  const current = {
    cwd: cp.cwd,
    runId: cp.runId,
    session: "s",
    anchor: "anchor",
    revision: 2,
    purpose: cp.objective,
    role: "primary",
    limits: ["offline"],
    outstanding: ["one", "two"],
    verified: [],
    checkpointSha256: createHash("sha256").update(JSON.stringify(cp)).digest("hex"),
  };
  let pin = current,
    hook;
  const ctx = {
    cwd: cp.cwd,
    sessionManager: {
      getSessionId: () => "s",
      getCwd: () => cp.cwd,
      getBranch: () => [
        { type: "custom", customType: "orchestrator:run", id: "anchor", data: "loop" },
      ],
    },
  };
  registerLoopContinuity(
    {
      on(name, fn) {
        assert.equal(name, "context");
        hook = fn;
      },
    },
    {
      current: () => pin,
      head: () => createHash("sha256").update(JSON.stringify(current)).digest("hex"),
      store: { load: () => cp },
    },
  );
  const user = { role: "user", content: "continue" };
  const event = { messages: [user] };
  const projected = hook(event, ctx);
  assert.equal(event.messages.length, 1);
  assert.deepEqual(
    hook(projected, ctx).messages.map((m) => m.content),
    projected.messages.map((m) => m.content),
  );
  assert.equal(projected.messages.at(-1), user);
  const body = JSON.parse(projected.messages[0].content);
  assert.equal(body.dispatchAllowed, false);
  assert.equal(body.disposition, "indeterminate: do not replay");
  assert.deepEqual(body.outstanding, current.outstanding);
  for (const field of ["session", "anchor", "cwd", "runId", "checkpointSha256", "purpose"]) {
    pin = { ...current, [field]: "other" };
    assert.match(hook(projected, ctx).messages[0].content, /Recovery withheld/);
  }
  pin = { ...current, revision: 1, outstanding: ["obsolete"] };
  assert.match(hook(projected, ctx).messages[0].content, /Recovery withheld/);
  pin = undefined;
  assert.deepEqual(hook(projected, ctx), event);
});

test("receiver reads only its pinned record, rechecks withdrawal and rejects rollback", async (t) => {
  const { mkdtempSync, writeFileSync, rmSync, symlinkSync, unlinkSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { receiverContinuitySource } = await import("../../src/loops/continuity.ts");
  const dir = mkdtempSync(join(tmpdir(), "receiver-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "binding.json");
  const record = { session: "s", revision: 2, runId: "loop" };
  const save = (obj) => writeFileSync(file, JSON.stringify(obj), { mode: 0o600 });
  const head = createHash("sha256").update(JSON.stringify(record)).digest("hex");
  save(record);
  let selected = head;
  const source = receiverContinuitySource({
    session: "s",
    file,
    approvedDigest: () => selected,
    store: { load: () => assert.fail() },
  });
  assert.equal(source.current("other"), undefined);
  assert.deepEqual(source.current("s"), record);
  save({ ...record, revision: 1 });
  assert.throws(() => source.current("s"));
  save(record);
  selected = undefined;
  assert.equal(source.current("s"), undefined);
  selected = head;
  save({ data: "x".repeat(20000) });
  assert.throws(() => source.current("s"));
  unlinkSync(file);
  symlinkSync("missing", file);
  assert.throws(() => source.current("s"));
});
