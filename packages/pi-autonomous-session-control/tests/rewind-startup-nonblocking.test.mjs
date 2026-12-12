// summary: "Red-first tests verifying ASC rewind session_start does not block on worktree snapshot or retention."
// read_when:
//   - "Changing rewind startup deferral, background warmup, or retention scheduling."

import assert from "node:assert/strict";
import test from "node:test";
import {
  ASC_REWIND_OP_CUSTOM_TYPE,
  ensureSnapshotForCurrentWorktree,
  registerRewindRuntime,
} from "../extensions/self/rewind/index.ts";
import { createRewindGitHarness } from "./rewind-harness.mjs";
import { createPiHarness, SessionManagerStub } from "./rewind-runtime-harness.mjs";

test("resumed session_start returns without blocking on worktree verification or retention", async () => {
  const gitHarness = await createRewindGitHarness();
  let harness;

  try {
    await gitHarness.writeRepoFile("tracked.txt", "resumed-state\n");
    const initial = await ensureSnapshotForCurrentWorktree(gitHarness.git);

    const sessionManager = new SessionManagerStub({
      sessionFile: `${gitHarness.repoRoot}/resumed-nonblocking.jsonl`,
      id: "session-resumed-nonblocking",
      cwd: gitHarness.repoRoot,
    });
    sessionManager.appendCustomEntry(ASC_REWIND_OP_CUSTOM_TYPE, {
      v: 1,
      snapshots: [initial.snapshot.commitSha],
      current: 0,
    });

    harness = createPiHarness(sessionManager);
    let warmupRelease;
    const warmupGate = new Promise((resolve) => {
      warmupRelease = resolve;
    });
    let warmupStarted = false;

    registerRewindRuntime(harness.pi, {
      maxSnapshots: 5,
      maxAgeDays: 30,
      beforeDeferredStartupWarmup: async () => {
        warmupStarted = true;
        await warmupGate;
      },
    });

    // session_start MUST resolve promptly even while deferred warmup is gated.
    const startResult = await Promise.race([
      harness.handlers
        .get("session_start")({ type: "session_start", reason: "startup" }, harness.ctx)
        .then(() => "resolved"),
      new Promise((resolve) => setTimeout(() => resolve("blocked"), 1500)),
    ]);

    assert.equal(
      startResult,
      "resolved",
      "session_start must not block on deferred worktree capture or retention",
    );

    // Release warmup gate and verify /asc-rewind-status awaits completion and sees verified retention.
    warmupRelease();
    await harness.commands.get("asc-rewind-status").handler("", harness.ctx);
    assert.equal(warmupStarted, true, "expected deferred warmup hook to execute");
    assert.match(harness.notifications.at(-1).message, /ASC rewind: available/);
    assert.match(harness.notifications.at(-1).message, /retention: (rewritten|preserved-empty)/);
  } finally {
    if (harness) {
      await harness.handlers.get("session_shutdown")({ type: "session_shutdown" }, harness.ctx);
    }
    await gitHarness.cleanup();
  }
});
