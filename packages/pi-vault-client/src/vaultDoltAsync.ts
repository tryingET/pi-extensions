// summary: non-blocking async Dolt CLI runner for read-only vault queries without stalling the Node event loop.
// read_when:
//   - running read-only Prompt Vault Dolt queries asynchronously during session startup or TUI footer refreshes.
import { execFile } from "node:child_process";

export interface AsyncDoltRunOptions {
  cwd: string;
  maxBuffer: number;
  timeout: number;
  env: NodeJS.ProcessEnv;
}

export function execDoltAsync(args: string[], options: AsyncDoltRunOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "dolt",
      args,
      {
        cwd: options.cwd,
        encoding: "utf-8",
        maxBuffer: options.maxBuffer,
        timeout: options.timeout,
        killSignal: "SIGTERM",
        env: options.env,
      },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(stdout);
      },
    );
  });
}
