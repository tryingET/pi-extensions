// ---
// summary: red-first tests for checkSocketConnectable ECONNRESET safety and non-blocking intercom session_start
// read_when:
//   - changing broker probe teardown or intercom session_start deferral
// ---
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  type IntercomExtensionAPI,
  type IntercomExtensionContext,
  type IntercomRegisteredTool,
  registerPeerMessagingIntercomExtension,
} from "../extensions/intercom.ts";
import type { ManagedPeerMessagingRuntime } from "../index.ts";
import { checkSocketConnectable } from "../src/spawn.ts";

test("checkSocketConnectable handles immediate post-connect RST without uncaught ECONNRESET", async () => {
  const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), "pm-rst-"));
  const socketPath = path.join(runtimeDir, "broker.sock");
  const uncaught: Error[] = [];
  const onUncaught = (err: Error) => {
    uncaught.push(err);
  };
  process.on("uncaughtException", onUncaught);

  const server = net.createServer((socket) => {
    // Force TCP/Unix immediate abort/reset right after accept to reproduce concurrent cold-boot ECONNRESET
    socket.on("error", () => {});
    socket.write(Buffer.from("x"));
    socket.destroy(new Error("forced reset"));
  });

  try {
    await new Promise<void>((resolve) => server.listen(socketPath, resolve));
    const paths = {
      runtimeDir,
      socketPath,
      pidPath: path.join(runtimeDir, "broker.pid"),
      spawnLockPath: path.join(runtimeDir, "broker.spawn.lock"),
    };

    const results = await Promise.all(
      Array.from({ length: 20 }, () => checkSocketConnectable(paths)),
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.equal(
      uncaught.length,
      0,
      `Unexpected uncaught errors: ${uncaught.map((e) => e.message).join("; ")}`,
    );
    assert.ok(results.every((value) => typeof value === "boolean"));
  } finally {
    process.off("uncaughtException", onUncaught);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
});

test("intercom session_start returns immediately without blocking on slow broker initialization", async () => {
  const eventHandlers = new Map<
    string,
    (event: unknown, ctx?: IntercomExtensionContext) => unknown
  >();
  const tools = new Map<string, IntercomRegisteredTool>();
  let resolveRuntime: ((runtime: ManagedPeerMessagingRuntime) => void) | undefined;
  const deferredRuntime = new Promise<ManagedPeerMessagingRuntime>((resolve) => {
    resolveRuntime = resolve;
  });

  const api: IntercomExtensionAPI = {
    on(event, handler) {
      eventHandlers.set(event, handler);
    },
    registerTool(tool) {
      tools.set(tool.name, tool);
    },
    sendMessage() {},
  };

  registerPeerMessagingIntercomExtension(api, {
    runtimeFactory: async () => deferredRuntime,
  });

  const ctx: IntercomExtensionContext = {
    cwd: "/repo/test",
    model: { id: "test-model" },
    sessionManager: {
      getCwd: () => "/repo/test",
      getSessionId: () => "session-nonblock",
      getSessionName: () => "nonblock",
    },
  };

  const result = await Promise.race([
    Promise.resolve(eventHandlers.get("session_start")?.({}, ctx)).then(() => "resolved"),
    new Promise((resolve) => setTimeout(() => resolve("blocked"), 150)),
  ]);

  assert.equal(result, "resolved", "session_start must not block on slow cold broker spawn");

  // Clean shutdown resolves cleanly
  const shutdown = eventHandlers.get("session_shutdown")?.({}, ctx);
  resolveRuntime?.({
    listPeers: async () => [],
    send: async () => ({ delivered: true, messageId: "m1" }),
    ask: async () => ({ id: "r1", timestamp: 1, content: { text: "ok" } }),
    status: async () => ({ connected: true, selfId: "s", activePeerCount: 0 }),
    disconnect: async () => {},
    updatePresence: async () => ({
      id: "s",
      addressLabel: "nonblock",
      cwd: "/repo/test",
      model: "test-model",
      pid: 1,
      startedAt: 1,
      lastActivity: 1,
      status: "idle",
    }),
    getPaths: () => ({
      runtimeDir: "/tmp/pm",
      socketPath: "/tmp/pm/broker.sock",
      pidPath: "/tmp/pm/broker.pid",
      spawnLockPath: "/tmp/pm/broker.spawn.lock",
    }),
    onMessage: () => () => {},
  });
  await shutdown;
});
