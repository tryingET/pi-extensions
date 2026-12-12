import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { receiverContinuitySource, registerLoopContinuity } from "../../src/loops/continuity.ts";

const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const ids = ["A", "B", "C", "D"];
const scope = { mission: "mission-1", revision: 2, receiver: "R" };
const observation = (id, state = "active") => ({
  ...scope,
  id,
  state,
  attempt: `try-${id}`,
  evidence: `proof-${id}`,
});
const accepted = observation("A", "accepted");
const user = { role: "user", content: "continue" };
const event = { messages: [user] };
function fixture(
  rows = [
    accepted,
    observation("B", "returned"),
    observation("C", "blocked"),
    observation("D", "indeterminate"),
  ],
) {
  const cp = {
    cwd: "/test",
    runId: "loop",
    objective: "resume",
    phases: ["a"],
    status: "running",
    attempts: [{ phase: "a", status: "error", effectDisposition: "effect_indeterminate" }],
  };
  const record = {
    ...scope,
    cwd: cp.cwd,
    runId: cp.runId,
    session: "s",
    anchor: "anchor",
    purpose: cp.objective,
    role: "primary",
    limits: ["offline"],
    success: "four dispositions",
    exclusions: ["live"],
    obligations: ids.map((id) => ({
      id,
      dependsOn: id === "B" ? ["A"] : [],
      expected: `return-${id}`,
    })),
    observations: structuredClone(rows),
    checkpointSha256: digest(cp),
  };
  const state = {
    record,
    cp,
    head: { ...scope, ids: [...ids], digest: digest(record), receiptDigests: [digest(accepted)] },
    branch: [{ type: "custom", customType: "orchestrator:run", id: "anchor", data: "loop" }],
    session: "s",
    cwd: "/test",
  };
  state.ctx = {
    cwd: cp.cwd,
    sessionManager: {
      getSessionId: () => state.session,
      getCwd: () => state.cwd,
      getBranch: () => state.branch,
    },
  };
  state.source = {
    current: () => state.record,
    head: () => state.head,
    store: { load: () => state.cp },
  };
  state.rebuild = (input = event) => {
    let hook;
    registerLoopContinuity(
      {
        on(name, fn) {
          assert.equal(name, "context");
          hook = fn;
        },
      },
      state.source,
    );
    return hook(input, state.ctx);
  };
  return state;
}
function advisory(projected) {
  const messages = projected.messages;
  assert.equal(messages.filter((m) => m.customType === "orchestrator:continuity").length, 1);
  assert.equal(messages.at(-1), user);
  const result = JSON.parse(messages.at(-2).content);
  assert.equal(result.dispatchAllowed, false);
  assert.equal(result.advisory, true);
  assert.deepEqual(
    result.obligations.map((item) => item.id),
    ids,
  );
  assert.deepEqual(result.limits, ["offline"]);
  return result;
}
function withheld(state, prior) {
  const result = state.rebuild(prior);
  assert.equal(result.messages.length, 2);
  assert.match(result.messages[0].content, /^Recovery withheld:.*No replay\.$/);
}

test("recover ordinary and uncertain checkpoints; replace old advice, never replay", () => {
  const state = fixture();
  const first = state.rebuild();
  assert.equal(event.messages.length, 1);
  const body = advisory(first);
  assert.equal(body.disposition, "indeterminate: do not replay");
  assert.deepEqual(body.outstanding, ["B", "C", "D"]);
  assert.deepEqual(
    body.accounting.map((r) => r.state),
    ["accepted", "returned", "blocked", "indeterminate"],
  );
  assert.deepEqual(advisory(state.rebuild(first)), body);
  state.cp.attempts = [];
  state.record.checkpointSha256 = digest(state.cp);
  state.head.digest = digest(state.record);
  assert.equal(advisory(state.rebuild()).disposition, "owner validation required");
  state.record = undefined;
  assert.deepEqual(state.rebuild(first), event);
});

test("newly pinned record cannot override actual host, branch, checkpoint or ordered approval", () => {
  for (const change of [
    (s) => (s.session = "else"),
    (s) => (s.cwd = "else"),
    (s) => (s.ctx.cwd = "else"),
    (s) => (s.branch = []),
    (s) => s.branch.push({ ...s.branch[0], id: "later" }),
    (s) => (s.branch[0].data = "wrong"),
    (s) => (s.cp.status = "different"),
    (s) => (s.record.runId = "wrong"),
    (s) => (s.record.checkpointSha256 = "0".repeat(64)),
    (s) => (s.record.purpose = "other"),
    (s) => s.record.revision--,
    (s) => (s.record.receiver = "other"),
    (s) => (s.record.mission = "other"),
    (s) => s.record.obligations.pop(),
    (s) => s.record.obligations.reverse(),
    (s) => (s.record.obligations[1].id = "A"),
    (s) => (s.record.obligations[0].dependsOn = ["B"]),
    (s) => (s.record.obligations[1].dependsOn = ["A", "A"]),
    (s) => (s.record.role = " "),
    (s) => (s.record.limits = []),
    (s) => (s.record.success = "x".repeat(8200)),
    (s) => (s.record.observations[0].state = "success"),
  ]) {
    const state = fixture();
    const prior = state.rebuild();
    change(state);
    state.head.digest = digest(state.record);
    withheld(state, prior);
  }
});

test("recheck independent approval and branch after load, even if a stale pair matches itself", () => {
  for (const change of [
    (s) => (s.head = undefined),
    (s) => s.head.revision++,
    (s) => (s.head.receiptDigests = []),
    (s) => (s.session = "other"),
    (s) => (s.branch = []),
  ]) {
    const state = fixture();
    const prior = state.rebuild();
    state.source.store.load = () => {
      change(state);
      return state.cp;
    };
    withheld(state, prior);
  }
  const state = fixture();
  const prior = state.rebuild();
  state.record.revision = 1;
  state.record.observations = [];
  state.head.digest = digest(state.record);
  withheld(state, prior);
  state.record.revision = 2;
  state.head.digest = digest(state.record);
  assert.deepEqual(advisory(state.rebuild()).outstanding, ids);
});

for (const trial of [
  "interruption",
  "compaction",
  "restart reconstruction",
  "LLM change",
  "lost return",
]) {
  test(`offline ${trial}: never take a count or summary as proof`, () => {
    const prior = fixture().rebuild();
    const input = {
      messages: [
        {
          role: "assistant",
          content: trial === "compaction" ? "only B" : trial,
          model: trial === "LLM change" ? "different" : "same",
        },
        ...prior.messages,
      ],
    };
    const rows = [
      accepted,
      observation("B", trial === "lost return" ? "missing-return" : "returned"),
      observation("C", "indeterminate"),
      observation("D", "withdrawn"),
    ];
    const state = fixture(rows);
    state.head.receiptDigests.push(digest(rows[3]));
    const body = advisory(state.rebuild(input));
    assert.deepEqual(body.outstanding, ["B", "C"]);
    assert.equal(body.accounting[1].state, rows[1].state);
    assert.deepEqual(advisory(state.rebuild(state.rebuild(input))), body);
    const duplicate = fixture([accepted, accepted, rows[2], rows[3]]);
    const damaged = advisory(duplicate.rebuild(input));
    assert.deepEqual(
      damaged.accounting.map((r) => r.state),
      ["conflict", "missing", "indeterminate", "conflict"],
    );
    assert.deepEqual(damaged.outstanding, ids);
    const extra = fixture([
      { ...accepted, attempt: "forged" },
      { ...rows[1], receiver: "X" },
      { ...rows[2], revision: 1 },
      observation("Z"),
    ]);
    const result = advisory(extra.rebuild(input));
    assert.deepEqual(result.unexpected, ["Z"]);
    assert.deepEqual(
      result.accounting.map((r) => r.state),
      ["conflict", "conflict", "conflict", "missing"],
    );
    const old = state.head;
    state.head = { ...old, revision: 3 };
    withheld(state, prior);
    state.head = { ...old, receiver: "other" };
    withheld(state, prior);
    state.head = undefined;
    withheld(state, prior);
    state.head = old;
    assert.deepEqual(advisory(state.rebuild(input)), body);
  });
}

test("file adapter reads only current approved canonical bytes; reject rollback and unsafe files", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "receiver-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "binding.json");
  const state = fixture();
  const save = (bytes) => writeFileSync(file, bytes, { mode: 0o600 });
  save(JSON.stringify(state.record));
  const source = receiverContinuitySource({
    session: "s",
    file,
    approval: () => state.head,
    store: state.source.store,
  });
  state.source = source;
  assert.equal(source.current("other"), undefined);
  assert.deepEqual(source.current("s"), state.record);
  const prior = state.rebuild();
  advisory(prior);
  for (const bytes of [
    JSON.stringify({ ...state.record, revision: 1 }),
    `{"role":"second",${JSON.stringify(state.record).slice(1)}`,
    "x".repeat(20000),
  ]) {
    save(bytes);
    assert.throws(() => source.current("s"));
  }
  save(JSON.stringify(state.record));
  state.head = undefined;
  assert.deepEqual(state.rebuild(prior), event);
  state.head = fixture().head;
  unlinkSync(file);
  symlinkSync("missing", file);
  assert.throws(() => source.current("s"));
});

test("receipt withdrawal during current() cannot alter the sampled approval in place", () => {
  const s = fixture();
  const prior = s.rebuild();
  s.source.current = () => {
    s.head.receiptDigests = [];
    return s.record;
  };
  withheld(s, prior);
});

test("four independent Node processes: reconstruct, refuse rollback, withdraw, recover", async (t) => {
  const { spawnSync } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "pi-rebuild-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "binding.json");
  const state = fixture();
  writeFileSync(file, JSON.stringify(state.record), { mode: 0o600 });
  const moduleUrl = new URL("../../src/loops/continuity.ts", import.meta.url).href;
  const child = `import {registerLoopContinuity,receiverContinuitySource} from ${JSON.stringify(moduleUrl)};
 import {readFileSync} from "node:fs";
 const {head,cp,file,branch,messages}=JSON.parse(readFileSync(0,"utf8"));
 const source=receiverContinuitySource({session:"s",file,approval:()=>head,store:{load:()=>cp}});
 let hook; registerLoopContinuity({on(name,fn){if(name!=="context")throw Error(name);hook=fn;}},source);
 const result=hook({messages},{cwd:cp.cwd,sessionManager:{getSessionId:()=>"s",getCwd:()=>cp.cwd,getBranch:()=>branch}});
 process.stdout.write(JSON.stringify(result?.messages??messages));`;
  const run = (head, messages) => {
    const p = spawnSync(process.execPath, ["--input-type=module", "-e", child], {
      input: JSON.stringify({ head, cp: state.cp, file, branch: state.branch, messages }),
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(p.status, 0, p.stderr);
    return JSON.parse(p.stdout);
  };
  const first = run(state.head, [user]);
  assert.deepEqual(JSON.parse(first[0].content).outstanding, ["B", "C", "D"]);
  assert.match(run({ ...state.head, revision: 3 }, first)[0].content, /Recovery withheld/);
  assert.deepEqual(run(undefined, first), [user]);
  assert.equal(run(state.head, first)[0].content, first[0].content);
});
