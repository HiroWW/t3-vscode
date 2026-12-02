import { execFile } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import type { ServerProviderUsageLimits, ServerProviderUsageWindow } from "@t3tools/contracts";

const execute = promisify(execFile);
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Only the command report is authoritative. A successful model turn's usage is token accounting. */
export function parseAntigravityUsage(value: unknown, checkedAt = new Date().toISOString()): ServerProviderUsageLimits {
  const report = record(value), command = record(report.command), data = record(command.data);
  if (report.status !== "SUCCESS" || command.name !== "usage" || !Array.isArray(data.groups)) {
    throw new Error("Antigravity did not return a successful /usage report.");
  }
  const windows: ServerProviderUsageWindow[] = [];
  for (const rawGroup of data.groups) {
    const group = record(rawGroup);
    if (typeof group.name !== "string" || !group.name.trim() || !Array.isArray(group.buckets)) continue;
    for (const rawBucket of group.buckets) {
      const bucket = record(rawBucket), remaining = bucket.remaining_fraction;
      if (bucket.disabled === true || bucket.enabled === false || typeof bucket.id !== "string" || !bucket.id.trim()
        || typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 1) continue;
      const cadence = bucket.window;
      if (cadence !== "5h" && cadence !== "weekly") continue;
      if (windows.some(window => window.id === bucket.id)) throw new Error("Antigravity returned duplicate quota bucket IDs.");
      const reset = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : NaN;
      windows.push({
        id: bucket.id, kind: cadence === "5h" ? "session" : "weekly",
        label: `${group.name} · ${cadence === "5h" ? "5h" : "Week"}`,
        usedPercent: (1 - remaining) * 100,
        windowDurationMins: cadence === "5h" ? 300 : 10080,
        ...(Number.isFinite(reset) && reset > 0 ? { resetsAt: new Date(reset).toISOString() } : {}),
      });
    }
  }
  if (!windows.length) throw new Error("Antigravity returned no supported quota buckets. Update agy and sign in again.");
  return { checkedAt, windows };
}

/** Uses the installed CLI's auth and current API identity without reading or copying credentials. */
export async function readAntigravityUsage(): Promise<ServerProviderUsageLimits> {
  const folder = await mkdtemp(join(tmpdir(), "t3-agv-usage-"));
  try {
    // A background refresh must never launch a browser for OAuth.
    const blocker = join(folder, "blocked-browser");
    await Promise.all(["blocked-browser", "xdg-open", "open"].map(name =>
      writeFile(join(folder, name), "#!/bin/sh\nexit 1\n", { mode: 0o700 })));
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      !key.startsWith("T3") && !["ELECTRON_RUN_AS_NODE", "VITE_HTTP_URL", "VITE_WS_URL"].includes(key)));
    Object.assign(env, { AGY_CLI_DISABLE_AUTO_UPDATE: "true", BROWSER: blocker, PATH: folder + delimiter + (env.PATH ?? "") });
    const localBinary = join(homedir(), ".local", "bin", "agy");
    const binary = await access(localBinary).then(() => localBinary, () => "agy");
    const options = { cwd: folder, env, timeout: 60_000, maxBuffer: 1024 * 1024, windowsHide: true };
    const version = (await execute(binary, ["--version"], { ...options, timeout: 15_000 })).stdout.trim();
    const match = /^(\d+)\.(\d+)\.(\d+)(?:\D|$)/.exec(version);
    if (!match || Number(match[1]) < 1 || Number(match[1]) === 1 && Number(match[2]) === 0
      || Number(match[1]) === 1 && Number(match[2]) === 1 && Number(match[3]) < 11) {
      throw new Error("Antigravity quota reports require agy 1.1.11 or later.");
    }
    const result = await execute(binary, ["-p", "/usage", "--output-format", "json"], options);
    return parseAntigravityUsage(JSON.parse(result.stdout));
  } catch (error) {
    // Child errors include stdout/stderr and may contain account or authentication details.
    if (error instanceof Error && error.message.startsWith("Antigravity")) throw new Error(error.message);
    throw new Error("Antigravity quota refresh failed. Run agy /usage in a terminal to check sign-in and connectivity.");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
