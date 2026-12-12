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

interface Scope {
  mission: string;
  revision: number;
  receiver: string;
}
interface Approval extends Scope {
  // Independently retained ordered IDs, digest of the *whole* current binding
  // and digests of the exact accepted/withdrawn observations, not just item IDs.
  ids: string[];
  digest: string;
  receiptDigests: string[];
}
const states = [
  "active",
  "outstanding",
  "blocked",
  "missing-return",
  "returned",
  "rejected",
  "indeterminate",
  "accepted",
  "withdrawn",
] as const;
interface Observation extends Scope {
  id: string;
  state: (typeof states)[number];
  attempt: string;
  evidence: string;
}
interface Binding extends Scope {
  session: string;
  cwd: string;
  anchor: string;
  runId: string;
  checkpointSha256: string;
  purpose: string;
  role: string;
  limits: string[];
  success: string;
  exclusions: string[];
  obligations: { id: string; dependsOn: string[]; expected: string }[];
  observations: Observation[];
}
export interface LoopContinuitySource {
  // Host-selected current approval; undefined withdraws. Never select by a
  // value supplied by the transcript, checkpoint or writable binding file.
  head(session: string): Approval | undefined;
  current(session: string): Binding | undefined;
  store: Pick<LoopRunCheckpointStore, "load">;
}
// All digests are SHA-256 over UTF-8 JSON.stringify in retained property order.
function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function valid(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid continuity binding");
}
const text = (value: unknown) =>
  typeof value === "string" && !!value.trim() && value === value.trim();
const key = (value: unknown) =>
  typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(value);
const hash = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const sameScope = (left: Scope, right: Scope) =>
  left.mission === right.mission &&
  left.revision === right.revision &&
  left.receiver === right.receiver;

export function receiverContinuitySource(options: {
  session: string;
  file: string;
  approval: () => Approval | undefined;
  store: LoopContinuitySource["store"];
}): LoopContinuitySource {
  const { session, file, approval, store } = options;
  valid(text(session) && isAbsolute(file));
  const head = (id: string) => (id === session ? approval() : undefined);
  return {
    head,
    store,
    current(id) {
      const expected = head(id);
      if (expected === undefined) return undefined;
      valid(hash(expected.digest));
      const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat = fstatSync(fd);
        valid(
          stat.isFile() &&
            stat.uid === process.getuid?.() &&
            stat.nlink === 1 &&
            (stat.mode & 0o077) === 0 &&
            stat.size >= 2 &&
            stat.size <= 16384,
        );
        const bytes = Buffer.alloc(stat.size + 1);
        valid(readSync(fd, bytes, 0, bytes.length, 0) === stat.size);
        const raw = bytes.subarray(0, stat.size);
        const record = JSON.parse(raw.toString("utf8"));
        valid(
          record?.session === id &&
            raw.equals(Buffer.from(JSON.stringify(record))) &&
            digest(record) === expected.digest,
        );
        return record;
      } finally {
        closeSync(fd);
      }
    },
  };
}

function account(pin: Binding, head: Approval) {
  valid(sameScope(pin, head) && Number.isSafeInteger(pin.revision) && pin.revision > 0);
  valid([pin.mission, pin.receiver, pin.anchor, pin.runId].every(key));
  valid([pin.session, pin.purpose, pin.role, pin.success].every(text) && isAbsolute(pin.cwd));
  valid(
    [pin.limits, pin.exclusions].every((group) => Array.isArray(group) && group.every(text)) &&
      pin.limits.length > 0,
  );
  valid(
    Array.isArray(pin.obligations) &&
      Array.isArray(head.ids) &&
      head.ids.length > 0 &&
      head.ids.length === pin.obligations.length,
  );
  valid(Array.isArray(head.receiptDigests) && head.receiptDigests.every(hash));
  const seen = new Set<string>();
  for (const [index, { id, dependsOn, expected }] of pin.obligations.entries()) {
    valid(key(id) && id === head.ids[index] && !seen.has(id) && text(expected));
    valid(
      Array.isArray(dependsOn) &&
        dependsOn.every((dep) => seen.has(dep)) &&
        new Set(dependsOn).size === dependsOn.length,
    );
    seen.add(id);
  }
  valid(Array.isArray(pin.observations));
  const groups = new Map<string, Observation[]>();
  for (const row of pin.observations) {
    valid(key(row.id) && key(row.attempt) && text(row.evidence) && states.includes(row.state));
    const group = groups.get(row.id) ?? [];
    group.push(row);
    groups.set(row.id, group);
  }
  const unexpected = [...groups.keys()].filter((id) => !seen.has(id));
  const accounting = head.ids.map((id) => {
    const rows = groups.get(id);
    if (!rows) return { id, state: "missing" };
    if (rows.length !== 1) return { id, state: "conflict", count: rows.length };
    const row = rows[0];
    const final = row.state === "accepted" || row.state === "withdrawn";
    if (!sameScope(row, head) || (final && !head.receiptDigests.includes(digest(row))))
      return { id, state: "conflict" };
    return { id, state: row.state, attempt: row.attempt, evidence: row.evidence };
  });
  const outstanding = accounting
    .filter((row) => row.state !== "accepted" && row.state !== "withdrawn")
    .map((row) => row.id);
  return { accounting, outstanding, unexpected };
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
      const id = session.getSessionId();
      const approval = structuredClone(source.head(id));
      const pin = source.current(id);
      if (!pin) return messages.length === event.messages.length ? undefined : { messages };
      valid(
        approval &&
          digest(pin) === approval.digest &&
          Buffer.byteLength(JSON.stringify(pin)) <= 16384,
      );
      // Snapshot the digest, not a mutable reference to the host's approval.
      const approved = digest(approval);
      const checkHost = () => {
        valid(
          id === session.getSessionId() &&
            pin.session === id &&
            pin.cwd === session.getCwd() &&
            pin.cwd === ctx.cwd,
        );
        const entry = session
          .getBranch()
          .findLast((e) => e.type === "custom" && e.customType === "orchestrator:run");
        valid(entry?.type === "custom" && entry.id === pin.anchor && entry.data === pin.runId);
      };
      checkHost();
      const results = account(pin, approval);
      const cp = source.store.load(pin.runId);
      valid(
        cp.runId === pin.runId &&
          cp.cwd === pin.cwd &&
          cp.objective === pin.purpose &&
          digest(cp) === pin.checkpointSha256,
      );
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
      const {
        mission,
        revision,
        receiver,
        purpose,
        role,
        limits,
        exclusions,
        success,
        obligations,
      } = pin;
      content = JSON.stringify({
        advisory: true,
        dispatchAllowed: false,
        mission,
        revision,
        receiver,
        purpose,
        role,
        limits,
        exclusions,
        success,
        obligations,
        ...results,
        disposition,
      });
      checkHost();
      const current = source.head(id);
      valid(
        Buffer.byteLength(content) <= 8192 &&
          current &&
          digest(current) === approved &&
          digest(pin) === current.digest,
      );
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
