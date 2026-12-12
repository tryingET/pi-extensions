import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  ONTOLOGY_GUIDANCE,
  ONTOLOGY_GUIDANCE_SECTION,
  registerOntologyPromptGuidance,
} from "../src/semantic/prompt-guidance.ts";

const INTERACTION_SOURCE = readFileSync(
  new URL("../src/adapters/interaction.ts", import.meta.url),
  "utf8",
);

test("interaction adapter avoids eager TriggerEditor barrel import", () => {
  assert.doesNotMatch(
    INTERACTION_SOURCE,
    /import\s*\{[^}]*\bTriggerEditor\b[^}]*\}\s*from\s*["']@tryinget\/pi-editor-registry["']/,
  );
  assert.match(INTERACTION_SOURCE, /@tryinget\/pi-editor-registry\/factory/);
  assert.match(INTERACTION_SOURCE, /@tryinget\/pi-editor-registry\/registry/);
});

test("prompt guidance skips non-ontology directories on disk and injects in ontology repos", () => {
  let before!: (
    event: { systemPromptOptions: { sections: Record<string, string> } },
    ctx: { cwd: string },
  ) => void;
  registerOntologyPromptGuidance({
    on(
      _name: string,
      handler: (
        event: { systemPromptOptions: { sections: Record<string, string> } },
        ctx: { cwd: string },
      ) => void,
    ) {
      before = handler;
    },
  } as never);
  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "pi-ontology-gating-"));
  try {
    const plainDir = path.join(tmpRoot, "plain-repo");
    const ontDir = path.join(tmpRoot, "ont-repo");
    const ontSubdir = path.join(ontDir, "packages", "sub");
    mkdirSync(plainDir, { recursive: true });
    mkdirSync(path.join(ontDir, "ontology"), { recursive: true });
    mkdirSync(ontSubdir, { recursive: true });
    writeFileSync(path.join(ontDir, "ontology", "manifest.yaml"), "name: test\n", "utf8");

    const plainEvent = { systemPromptOptions: { sections: {} as Record<string, string> } };
    before(plainEvent, { cwd: plainDir });
    assert.equal(
      plainEvent.systemPromptOptions.sections[ONTOLOGY_GUIDANCE_SECTION],
      undefined,
      "real directory without ontology/manifest.yaml must not receive +728 B guidance",
    );

    const ontEvent = { systemPromptOptions: { sections: {} as Record<string, string> } };
    before(ontEvent, { cwd: ontSubdir });
    assert.equal(
      ontEvent.systemPromptOptions.sections[ONTOLOGY_GUIDANCE_SECTION],
      ONTOLOGY_GUIDANCE,
      "directory under an ontology/manifest.yaml repo must receive ontology guidance",
    );
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});
