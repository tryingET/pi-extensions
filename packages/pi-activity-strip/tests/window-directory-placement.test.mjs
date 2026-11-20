import assert from "node:assert/strict";
import test from "node:test";
import { resolveWindowDirectory, resolveWorkspaceView } from "../src/common/workspace-view.mjs";

const workspaces = [1, 2, 3, 4, 5].map((id) => ({ id, idx: id }));
const hidden = {
  sessionId: "synthetic-session",
  titleSuffix: " · tab-one",
  terminalKind: "ghostty-surface",
  terminalFamily: "main",
  terminalSurfaceId: "1",
  terminalKey: "ghostty:main:1",
  repoLabel: "synthetic",
};
const host = {
  id: 51,
  pid: 300,
  workspace_id: 1,
  title: "other tab",
  is_focused: false,
  app_id: "com.mitchellh.ghostty",
};

test("directory resolves one hidden host per session, not once per workspace", () => {
  let reads = 0;
  const options = {
    resolveHostPid: () => {
      reads++;
      return host.pid;
    },
  };
  const directory = (workspaces) => resolveWindowDirectory([host], workspaces, [hidden], options);
  assert.equal(directory([]).entries.length, 0);
  assert.equal(reads, 0, "no valid workspace needs a placement read");
  assert.equal(directory(workspaces).entries.length, 1);
  assert.equal(reads, 1, "place globally exactly once");
  assert.equal(directory(workspaces).entries.length, 1);
  assert.equal(reads, 2, "no stale placement survives between reconciliations");
});

test("focused and directory passes see fresh bindings; missing/ambiguous global evidence never places a tab", () => {
  // Reuse the same objects and arrays across calls: their identity is not a freshness token.
  const windows = [host, { ...host, id: 52, workspace_id: 2 }];
  let binding = null;
  const options = { resolveHostPid: () => host.pid, lookupBinding: () => binding };
  const directory = () => resolveWindowDirectory(windows, workspaces, [hidden], options);
  assert.deepEqual(resolveWorkspaceView(windows, workspaces[0], [hidden], options).sessions, []);
  assert.deepEqual(directory().entries, [], "global host ambiguity spans workspaces");
  binding = { windowId: 52, windowPid: host.pid };
  const admitted = directory();
  const [placed] = resolveWorkspaceView(windows, workspaces[1], [hidden], options).sessions;
  assert.deepEqual(admitted.cards.get(placed.cardId), placed);
  assert.deepEqual(
    admitted.entries.map((e) => [e.workspaceId, e.windowId, e.hiddenTab]),
    [[2, 52, true]],
  );
  windows.pop();
  assert.equal(directory().entries[0].windowId, 51, "current sole host wins, not an old binding");
  windows.pop();
  assert.deepEqual(directory().entries, [], "closed host disappears on the next call");
  const visible = { ...host, title: `agent${hidden.titleSuffix}`, is_focused: true };
  windows.push(visible, { ...visible, id: 52, workspace_id: 2, is_focused: false });
  assert.deepEqual(
    directory().entries,
    [],
    "two matching titles globally are not two local exact matches",
  );
  windows.pop();
  const [restored] = directory().entries;
  assert.equal(restored.hiddenTab, false);
  assert.equal(restored.current, true);
});
