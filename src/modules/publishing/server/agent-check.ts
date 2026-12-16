import "server-only";

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type AgentCheck = { ok: boolean; message: string; details?: Record<string, unknown> };

export function checkLocalPublishingAgent(): AgentCheck {
  const projectRoot = process.cwd();
  const script = path.join(projectRoot, "scripts", "browser-agent.ts");
  if (!fs.existsSync(script)) {
    return { ok: false, message: `Browser agent script is missing: ${script}` };
  }

  const tsxPkg = path.join(projectRoot, "node_modules", "tsx", "package.json");
  const playwrightPkg = path.join(projectRoot, "node_modules", "playwright", "package.json");
  if (!fs.existsSync(tsxPkg)) {
    return { ok: false, message: "Local agent dependency missing: tsx. Run npm install." };
  }
  if (!fs.existsSync(playwrightPkg)) {
    return { ok: false, message: "Local agent dependency missing: playwright. Run npm install." };
  }

  // Sanity-check that Node can spawn a process in this environment.
  try {
    const r = spawnSync(process.execPath, ["-e", "process.stdout.write('ok')"], { encoding: "utf8", timeout: 5000 });
    if (r.error || r.status !== 0 || (r.stdout || "").trim() !== "ok") {
      return { ok: false, message: `Local process spawn check failed: ${r.error?.message || r.stderr || "unknown error"}` };
    }
  } catch (e) {
    return { ok: false, message: `Local process spawn check failed: ${e instanceof Error ? e.message : String(e)}` };
  }

  const tempDir = path.join(os.tmpdir(), "social-studio-agent-check");
  try {
    fs.mkdirSync(tempDir, { recursive: true });
    fs.accessSync(tempDir, fs.constants.W_OK);
  } catch (e) {
    return { ok: false, message: `Temp/log directory is not writable: ${e instanceof Error ? e.message : String(e)}` };
  }

  return { ok: true, message: "Local publishing agent prerequisites look available.", details: { projectRoot, script } };
}
