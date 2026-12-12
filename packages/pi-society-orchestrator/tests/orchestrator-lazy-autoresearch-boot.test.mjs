import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const ORCHESTRATOR_SOURCE = readFileSync(
  new URL("../extensions/society-orchestrator.ts", import.meta.url),
  "utf8",
);
const LIVE_REG_SOURCE = readFileSync(
  new URL("../src/extension/autoresearch-live-registration.ts", import.meta.url),
  "utf8",
);
const ADAPTER_REG_SOURCE = readFileSync(
  new URL("../src/extension/autoresearch-adapter-registrations.ts", import.meta.url),
  "utf8",
);

test("society-orchestrator avoids eager static runtime imports of autoresearch supervisors at boot", () => {
  assert.doesNotMatch(
    ORCHESTRATOR_SOURCE,
    /import\s*\{[^}]*\bAutoresearchLiveSupervisionRunner\b[^}]*\}\s*from\s*["']\.\.\/src\/runtime\/autoresearch-supervisor-runner\.ts["']/,
  );
  assert.doesNotMatch(
    ORCHESTRATOR_SOURCE,
    /import\s*\{[^}]*\bAutoresearchManifestCampaignSupervisor\b[^}]*\}\s*from\s*["']\.\.\/src\/runtime\/autoresearch-manifest-campaign-supervision\.ts["']/,
  );
  assert.doesNotMatch(
    ORCHESTRATOR_SOURCE,
    /import\s*\{[^}]*\bAutoresearchSelfHostingSupervisor\b[^}]*\}\s*from\s*["']\.\.\/src\/runtime\/autoresearch-self-hosting-supervision\.ts["']/,
  );
  assert.doesNotMatch(
    LIVE_REG_SOURCE,
    /import\s*\{[^}]*\brunAutoresearchLevel4CampaignRunner\b[^}]*\}\s*from\s*["']\.\.\/runtime\/autoresearch-supervisor-runner\.ts["']/,
  );
  assert.doesNotMatch(
    ADAPTER_REG_SOURCE,
    /import\s*\{[^}]*\bloadAutoresearchLearningPacketWithSource\b[^}]*\}\s*from\s*["']\.\.\/runtime\/autoresearch-learning-kes-adapter\.ts["']/,
  );
});
