/**
 * The parish website check runs on Railway as a cron service (owner, 2026-12-05: "it can
 * use railway resources … that is why I want that feature to be efficient"). These are
 * offline checks on .railway/railway.ts: a scheduled job that exits, never restarted,
 * small limits, its own lean image, the database by reference (no value written), and the
 * pause switch. The file is read as text, as in railway-worker-service-parked.test.ts.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const CODE = readFileSync(path.join(ROOT, ".railway", "railway.ts"), "utf8").replace(
  /^\s*\/\/.*$/gm,
  "",
);

function serviceBlock(name: string): string {
  const start = CODE.indexOf(`service(${JSON.stringify(name)},`);
  if (start < 0) throw new Error(`.railway/railway.ts declares no service ${name}`);
  const open = CODE.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < CODE.length; i++) {
    if (CODE[i] === "{") depth++;
    if (CODE[i] === "}" && --depth === 0) return CODE.slice(open, i + 1);
  }
  throw new Error(`service ${name} has unbalanced braces`);
}

function setting(block: string, key: string): string | number | boolean | undefined {
  const match = block.match(
    new RegExp(`\\b${key}:\\s*("(?:[^"\\\\]|\\\\.)*"|-?\\d+(?:\\.\\d+)?|true|false)`),
  );
  return match ? (JSON.parse(match[1]!) as string | number | boolean) : undefined;
}

const check = serviceBlock("parish-website-check");

describe("Railway service parish-website-check", () => {
  it("stays inside the named partial and is part of the project", () => {
    expect(CODE).toMatch(/export const partial = "viafidei";/);
    expect(CODE).toMatch(/resources:\s*\[web, worker, parishCheck\]/);
    expect(check).toContain('github("SRAS2024/viafidei", { branch: "main" })');
  });

  it("builds its own lean image and starts the bundled job", () => {
    expect(setting(check, "builder")).toBe("DOCKERFILE");
    expect(setting(check, "dockerfilePath")).toBe("Dockerfile.parish-check");
    expect(existsSync(path.join(ROOT, "Dockerfile.parish-check"))).toBe(true);
    const dockerfile = readFileSync(path.join(ROOT, "Dockerfile.parish-check"), "utf8");
    expect(dockerfile).toContain("scripts/parishes/website-check-cron.ts");
    expect(dockerfile).toContain("--outfile=dist/parish-website-check.mjs");
    expect(String(setting(check, "startCommand"))).toMatch(
      /^node --max-old-space-size=\d+ dist\/parish-website-check\.mjs$/,
    );
  });

  it("rebuilds only when what the bundle is made of changes", () => {
    for (const pattern of [
      "Dockerfile.parish-check",
      "scripts/parishes/website-check-cron.ts",
      "src/**",
      "prisma/**",
      "package-lock.json",
    ]) {
      expect(check).toContain(JSON.stringify(pattern));
    }
  });

  it("is a cron job that exits: scheduled, never restarted, no healthcheck, never asleep", () => {
    expect(setting(check, "cronSchedule")).toBe("*/30 * * * *");
    expect(setting(check, "restartPolicyType")).toBe("NEVER");
    expect(check).not.toMatch(/healthcheckPath|sleepApplication|numReplicas/);
  });

  it("has small limits: at most one vCPU and 512 MB", () => {
    const cpu = Number(setting(check, "cpu"));
    expect(cpu).toBeGreaterThan(0);
    expect(cpu).toBeLessThanOrEqual(1);
    const memory = check.match(/memoryBytes:\s*(\d+)\s*\*\s*1024\s*\*\s*1024/);
    expect(memory).not.toBeNull();
    expect(Number(memory![1])).toBeLessThanOrEqual(512);
    expect(Number(memory![1])).toBeGreaterThanOrEqual(256);
  });

  it("reads the database by reference, writes no secret, and can be paused", () => {
    expect(check).toMatch(/DATABASE_URL:\s*web\.env\.DATABASE_URL/);
    expect(setting(check, "PARISH_WEBSITE_CHECK")).toBe("on");
    for (const key of [
      "PARISH_WEBSITE_CHECK_LIMIT",
      "PARISH_WEBSITE_CHECK_CONCURRENCY",
      "PARISH_WEBSITE_CHECK_BUDGET_MS",
      "PARISH_WEBSITE_CHECK_RUN_REQUESTS",
      "PARISH_WEBSITE_CHECK_DAILY_REQUESTS",
    ]) {
      expect(Number(setting(check, key)), key).toBeGreaterThan(0);
    }
    expect(check).not.toMatch(/postgres(?:ql)?:\/\//i);
  });
});
