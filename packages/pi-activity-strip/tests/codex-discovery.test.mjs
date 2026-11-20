// ---
// summary: "exercises Codex thread binding across descriptor, clock and index lifecycle changes"
// read_when:
//   - "changing how a Codex tab acquires or loses a thread identity"
// ---

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { discoverAgentTabs } from "../src/native/agent-discovery.mjs";
import { bindCodexThread } from "../src/native/codex-discovery.mjs";

const cwd = "/projects/example";
const now = 1_800_000_000_000;
const active = "/codex/sessions/rollout-active.jsonl";
const other = "/codex/sessions/rollout-other.jsonl";

test("all distinct open rollout paths participate in the identity decision", () => {
  const thread = { id: "known", rolloutPath: active, cwd, createdAtMs: now };
  const bind = (openPaths, threads = [thread]) =>
    bindCodexThread({ processId: 40, startedAt: now, cwd, openPaths }, threads);
  assert.equal(bind([other]), null, "an unindexed rollout contradicts the same-cwd decoy");
  assert.equal(bind([active, other]), null, "a known path does not cancel an unknown one");
  assert.equal(bind([other, active]), null, "fd enumeration order is immaterial");
  assert.equal(bind([active, active]), thread, "two fds for the same file are not ambiguous");
  assert.equal(bind([active], [thread, { ...thread, id: "collision" }]), null);
  assert.equal(bind([]), thread, "no rollout: unique cwd/birth fallback is unchanged");
});

test("discovery retries indexing and never grants a session from a made-up process start", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "strip-codex-index-"));
  const db = new DatabaseSync(path.join(home, "state_1.sqlite"));
  t.after(() => {
    db.close();
    fs.rmSync(home, { recursive: true, force: true });
  });
  db.exec(
    `CREATE TABLE threads (id, rollout_path, cwd, title, created_at_ms, updated_at_ms, archived)`,
  );
  const insert = db.prepare("INSERT INTO threads VALUES (?, ?, ?, ?, ?, ?, 0)");
  insert.run("decoy", other, cwd, "Unrelated tab", now, now);

  let descriptor = "";
  let ticks = "";
  const files = {
    "/proc/uptime": "600.00 30.00",
    "/proc/40/comm": "codex",
    "/proc/40/environ": "TERM_PROGRAM=ghostty\0GHOSTTY_SURFACE_ID=19\0",
    "/proc/39/comm": "ghostty",
  };
  const tails = [];
  const procfs = {
    readFile: (p) =>
      p === "/proc/40/stat" ? `40 (codex) S 39 ${"0 ".repeat(17)}${ticks}` : (files[p] ?? ""),
    readLink: (p) =>
      ({ "/proc/40/cwd": cwd, "/proc/39/exe": "/usr/bin/ghostty", "/proc/40/fd/4": descriptor })[
        p
      ] ?? "",
    readDir: (p) => (p === "/proc" ? ["40"] : p === "/proc/40/fd" && descriptor ? ["4"] : []),
    readTail: (p) => {
      tails.push(p);
      return "";
    },
    statMtimeMs: () => 42,
  };
  const telemetryCache = new Map();
  const scan = () =>
    discoverAgentTabs({ procfs, env: { CODEX_HOME: home }, now: () => now, telemetryCache })[0];
  const processOnly = () => {
    const card = scan();
    assert.equal(card.sessionId, "agent:codex:40");
    assert.equal(card.agentSessionKey, "");
    assert.equal(card.titleSuffix, "");
    return card;
  };
  assert.equal(processOnly().startedAt, 0, "missing start ticks must not turn into scan time");
  ticks = "59900";
  assert.equal(
    scan().agentSessionKey,
    "decoy",
    "with known birth, the only same-cwd thread qualifies",
  );
  descriptor = `${other} (deleted)`;
  processOnly(); // A deleted descriptor proves neither absence nor identity of a replacement at the same path.
  descriptor = active;
  processOnly(); // The live file exists before its index entry does. Don't borrow a decoy's telemetry.
  assert.deepEqual(tails, [other]);
  insert.run("active", active, "/another-cwd", "Actual tab", now - 90_000, now);
  ticks = "";
  const bound = scan();
  assert.equal(
    bound.agentSessionKey,
    "active",
    "next scan resolves the exact fd without needing birth or cwd",
  );
  assert.equal(bound.titleSuffix, "Actual tab");
  assert.deepEqual(tails, [other, active]);
});
