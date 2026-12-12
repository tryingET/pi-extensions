// summary: Opt-in, receiver-pinned loop continuity for Pi context, never dispatch.
// read_when: Changing branch or checkpoint validation for interrupted loops.
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  deriveResumePhase,
  LoopResumeError,
  type LoopRunCheckpointStore,
} from "./run-checkpoint.ts";

export interface LoopContinuitySource {
  // Supplied by the receiver, not by the transcript or model. Undefined revokes access.
  // SHA-256 of the current serialized binding, independently pinned by the receiver.
  head(session: string): string | undefined;
  current(session: string):
    | {
        session: string;
        cwd: string;
        anchor: string;
        runId: string;
        checkpointSha256: string;
        revision: number;
        purpose: string;
        role: string;
        limits: string[];
        outstanding: string[];
        verified: string[];
      }
    | undefined;
  store: Pick<LoopRunCheckpointStore, "load">;
}
// Host-only options. The approval must come from outside the writable mission
// file and transcript. Returning undefined withdraws it, including on restart.
export function receiverContinuitySource(options: {
  session: string;
  file: string;
  approvedDigest: () => string | undefined;
  store: LoopContinuitySource["store"];
}): LoopContinuitySource {
  const { session, file, approvedDigest, store } = options;
  if (!session || !isAbsolute(file))
    throw Error("Explicit receiver session and absolute file required");
  const head = (id: string) => (id === session ? approvedDigest() : undefined);
  return {
    head,
    store,
    current(id) {
      const expected = head(id);
      if (expected === undefined) return undefined;
      if (!/^[a-f0-9]{64}$/.test(expected)) throw Error("Invalid receiver digest");
      const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat = fstatSync(fd);
        if (
          !stat.isFile() ||
          stat.uid !== process.getuid?.() ||
          stat.nlink !== 1 ||
          (stat.mode & 0o077) !== 0 ||
          stat.size < 2 ||
          stat.size > 16384
        )
          throw Error("Unsafe binding file");
        const bytes = Buffer.alloc(stat.size + 1);
        if (readSync(fd, bytes, 0, bytes.length, 0) !== stat.size) throw Error("Binding changed");
        const record = JSON.parse(bytes.toString("utf8", 0, stat.size));
        if (
          record?.session !== id ||
          createHash("sha256").update(JSON.stringify(record)).digest("hex") !== expected
        )
          throw Error("Unapproved binding");
        return record;
      } finally {
        closeSync(fd);
      }
    },
  };
}
const customType = "orchestrator:continuity";
export function registerLoopContinuity(pi: ExtensionAPI, source: LoopContinuitySource) {
  pi.on("context", (event, ctx) => {
    const messages = event.messages.filter(
      (m) => !(m.role === "custom" && m.customType === customType),
    );
    let content: string;
    try {
      const session = ctx.sessionManager;
      const pin = source.current(session.getSessionId());
      if (!pin) return messages.length === event.messages.length ? undefined : { messages };
      if (
        createHash("sha256").update(JSON.stringify(pin)).digest("hex") !==
          source.head(session.getSessionId()) ||
        pin.session !== session.getSessionId() ||
        pin.cwd !== session.getCwd() ||
        ctx.cwd !== pin.cwd
      )
        throw Error();
      const entry = session
        .getBranch()
        .findLast((e) => e.type === "custom" && e.customType === "orchestrator:run");
      if (
        entry?.type !== "custom" ||
        entry.id !== pin.anchor ||
        entry.customType !== "orchestrator:run" ||
        entry.data !== pin.runId
      )
        throw Error();
      const cp = source.store.load(pin.runId);
      if (
        cp.runId !== pin.runId ||
        cp.cwd !== pin.cwd ||
        cp.objective !== pin.purpose ||
        createHash("sha256").update(JSON.stringify(cp)).digest("hex") !== pin.checkpointSha256
      )
        throw Error();
      let disposition = "owner validation required";
      try {
        deriveResumePhase(cp);
      } catch (error) {
        if (
          !(error instanceof LoopResumeError) ||
          error.failureKind !== "loop_resume_effect_indeterminate"
        )
          throw error;
        disposition = "indeterminate: do not replay";
      }
      const { purpose, role, limits, outstanding, verified, revision } = pin;
      if (
        !Number.isSafeInteger(revision) ||
        revision < 1 ||
        !limits.length ||
        !outstanding.length ||
        ![limits, outstanding, verified].every(
          (v) => Array.isArray(v) && v.every((item) => typeof item === "string" && item.trim()),
        ) ||
        typeof role !== "string"
      )
        throw Error();
      content = JSON.stringify({
        advisory: true,
        dispatchAllowed: false,
        purpose,
        role,
        limits,
        outstanding,
        verified,
        revision,
        disposition,
      });
      if (
        Buffer.byteLength(content) > 8192 ||
        createHash("sha256").update(JSON.stringify(pin)).digest("hex") !==
          source.head(session.getSessionId())
      )
        throw Error();
    } catch {
      content = "Recovery withheld: verify current receiver and checkpoint. No replay.";
    }
    const index = messages.at(-1)?.role === "user" ? messages.length - 1 : messages.length;
    messages.splice(index, 0, {
      role: "custom",
      customType,
      content,
      display: false,
      timestamp: Date.now(),
    });
    return { messages };
  });
}
