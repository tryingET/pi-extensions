// Opt-in microbenchmark: node tests/support/benchmark-window-directory.mjs (synthetic data only).
// Keep publication, GTK, IPC, and real filesystem latency out of this placement-only comparison.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { resolveWindowDirectory } from "../../src/common/workspace-view.mjs";

const workspaces = Array.from({ length: 5 }, (_, idx) => ({ id: idx + 1, idx: idx + 1 }));
for (const count of [10, 50, 100, 150]) {
  const sessions = Array.from({ length: count }, (_, i) => ({
    sessionId: `00000000-0000-4000-8000-${(i + 1).toString(16).padStart(12, "0")}`,
    publisherId: `publisher-${i}`,
    repoLabel: `project-${i % 9}`,
    terminalKind: "ghostty-surface",
    terminalFamily: "main",
    terminalKey: `ghostty:main:${i + 1}`,
    terminalSurfaceId: String(i + 1),
    state: i % 3 === 0 ? "thinking" : "idle",
  }));
  const windows = sessions.map((s, i) => ({
    id: i + 1,
    workspace_id: (i % workspaces.length) + 1,
    is_focused: i === 1,
    pid: 5000 + i,
    app_id: "com.mitchellh.ghostty",
    title:
      i % 5 === 0
        ? "other tab"
        : `π · gs:main:${s.terminalSurfaceId} · ${s.sessionId.replaceAll("-", "")}`,
  }));
  const options = { resolveHostPid: (s) => 4999 + Number(s.terminalSurfaceId) };
  const resolve = () =>
    resolveWindowDirectory(windows, workspaces, sessions, options).entries.length;
  assert.equal(resolve(), count);
  for (let i = 0; i < 25; i++) resolve();
  const means = [];
  for (let sample = 0; sample < 11; sample++) {
    const start = performance.now();
    for (let i = 0; i < 25; i++) resolve();
    means.push((performance.now() - start) / 25);
  }
  means.sort((a, b) => a - b);
  console.log(
    JSON.stringify({ tabs: count, workspaces: 5, msPerCallMedian: Number(means[5].toFixed(3)) }),
  );
}
