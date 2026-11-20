// ---
// summary: "checks byte bounds at the agy SQLite/JS boundary for recent steps and historical prompts"
// read_when:
//   - "changing the agy step query, projection limits, or read-only fallback"
// ---
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync, StatementSync } from "node:sqlite";
import test from "node:test";
import { AGY_STEP_STATUS, AGY_STEP_TYPE, parseAgySteps } from "../src/common/agy-conversation.mjs";
import { AGY_PAYLOAD_LIMIT, AGY_STEP_WINDOW, readAgySteps } from "../src/native/agy-discovery.mjs";

const META_LIMIT = 64 * 1024;
const { GENERIC, USER_INPUT } = AGY_STEP_TYPE;
const { WAITING, DONE } = AGY_STEP_STATUS;

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-bounds-"));
  const file = path.join(dir, "conversation.db");
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true });
  });
  db.exec(
    "CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB)",
  );
  return { db, file };
}

test("oversized metadata and payload do not cross from SQLite into JS in either step query", (t) => {
  const { db, file } = fixture(t);
  const insert = db.prepare("INSERT INTO steps VALUES (?, ?, ?, zeroblob(?), zeroblob(?))");
  insert.run(0, USER_INPUT, DONE, META_LIMIT + 1, AGY_PAYLOAD_LIMIT + 1);
  for (let idx = 1; idx < AGY_STEP_WINDOW; idx++) insert.run(idx, GENERIC, DONE, 1, 1);
  insert.run(AGY_STEP_WINDOW, GENERIC, WAITING, META_LIMIT + 1, AGY_PAYLOAD_LIMIT + 1);
  // Observe the actual SQLite driver result *before* the application maps rows. A JS-side size
  // check can produce identical telemetry but has already paid the entire native-to-JS copy.
  const rawSizes = [];
  for (const method of ["all", "get"]) {
    const original = StatementSync.prototype[method];
    t.mock.method(StatementSync.prototype, method, function (...args) {
      const result = original.apply(this, args);
      for (const row of method === "all" ? result : [result]) {
        if (row?.idx === 0 || row?.idx === AGY_STEP_WINDOW) {
          rawSizes.push([
            row.idx,
            row.metadata?.byteLength ?? null,
            row.step_payload?.byteLength ?? null,
          ]);
        }
      }
      return result;
    });
  }
  const rows = readAgySteps(file);
  assert.deepEqual(rawSizes, [
    [AGY_STEP_WINDOW, null, null],
    [0, null, null],
  ]);
  assert.equal(rows.length, AGY_STEP_WINDOW + 1);
  assert.equal(parseAgySteps(rows).state, "waiting", "type and status survive without detail");
  for (const row of [rows[0], rows.at(-1)]) {
    assert.equal(row.metadata, null);
    assert.equal(row.payload, null);
  }
});

test("agy detail limits are inclusive and independent; read failure still retries", (t) => {
  const { db, file } = fixture(t);
  const insert = db.prepare("INSERT INTO steps VALUES (?, ?, ?, zeroblob(?), zeroblob(?))");
  insert.run(1, USER_INPUT, DONE, META_LIMIT, AGY_PAYLOAD_LIMIT);
  insert.run(2, GENERIC, WAITING, META_LIMIT + 1, 3);
  insert.run(3, GENERIC, WAITING, 4, AGY_PAYLOAD_LIMIT + 1);
  db.exec("BEGIN EXCLUSIVE");
  assert.equal(readAgySteps(file), null, "busy is not an empty conversation");
  db.exec("ROLLBACK");
  assert.deepEqual(
    readAgySteps(file).map((r) => [r.idx, r.metadata?.length ?? null, r.payload?.length ?? null]),
    [
      [3, 4, null],
      [2, null, 3],
      [1, META_LIMIT, AGY_PAYLOAD_LIMIT],
    ],
  );
});

test("ordinary historical prompt survives the SQL projection", (t) => {
  const { db, file } = fixture(t);
  // Cortex user text "ok": field 19 containing string field 2.
  db.prepare("INSERT INTO steps VALUES (0, ?, ?, NULL, ?)").run(
    USER_INPUT,
    DONE,
    Buffer.from([0x9a, 1, 4, 0x12, 2, 111, 107]),
  );
  for (let idx = 1; idx <= AGY_STEP_WINDOW; idx++)
    db.prepare("INSERT INTO steps VALUES (?, ?, ?, NULL, NULL)").run(idx, GENERIC, WAITING);
  const telemetry = parseAgySteps(readAgySteps(file));
  assert.equal(telemetry.lastPrompt, "ok");
  assert.equal(telemetry.state, "waiting");
});
