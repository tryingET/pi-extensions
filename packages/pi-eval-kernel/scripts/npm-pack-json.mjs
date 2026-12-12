#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import { runNpmPackJsonCli } from "../../../scripts/npm-pack-json.mjs";

export {
  normalizeNpmPackJson,
  parseNpmPackJson,
  runNpmPackJsonCli,
} from "../../../scripts/npm-pack-json.mjs";

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runNpmPackJsonCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
