/**
 * The pray-along planner's --if-changed (scripts/voice/plan-fingerprint.ts): the engine's
 * daily plan is skipped only when nothing a plan depends on changed since a full plan
 * under seven days old, and anything it cannot read means a full plan.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FULL_PLAN_EVERY_MS,
  codeFingerprint,
  dataFingerprint,
  lastPlanFile,
  mayRecordPlan,
  planDecision,
  planFingerprint,
  readLastPlan,
  writeLastPlan,
  type FingerprintDb,
  type LastPlan,
  type PlanFingerprint,
} from "../../scripts/voice/plan-fingerprint";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-14T09:00:00.000Z");

const fingerprint = (over: Partial<PlanFingerprint> = {}): PlanFingerprint => ({
  code: { head: "73fd757a", uncommitted: "" },
  voices: "registry-hash",
  content: { published: 1_204, lastChanged: "2026-12-10T08:00:00.000Z" },
  translations: { done: 351_220, lastChanged: "2026-12-11T22:52:00.000Z" },
  ...over,
});

const recorded = (at: number, f = fingerprint()): LastPlan => ({
  at: new Date(at).toISOString(),
  fingerprint: f,
});

describe("planDecision", () => {
  it("skips a day when nothing changed since a full plan", () => {
    expect(planDecision(recorded(NOW - DAY), fingerprint(), NOW)).toEqual({
      skip: true,
      since: "2026-12-13T09:00:00.000Z",
    });
  });

  it("plans when any input changed, and says which", () => {
    const cases: Array<[Partial<PlanFingerprint>, string]> = [
      [{ code: { head: "8d56cbf9", uncommitted: "" } }, "the code"],
      [{ code: { head: "73fd757a", uncommitted: "a-local-edit" } }, "the code"],
      [{ voices: "a-new-voice" }, "the voices"],
      [
        { content: { published: 1_205, lastChanged: "2026-12-10T08:00:00.000Z" } },
        "the prayers, novenas or guides",
      ],
      [
        { content: { published: 1_204, lastChanged: "2026-12-13T10:00:00.000Z" } },
        "the prayers, novenas or guides",
      ],
      [
        { translations: { done: 351_221, lastChanged: "2026-12-11T22:52:00.000Z" } },
        "the translations",
      ],
      [
        { translations: { done: 351_220, lastChanged: "2026-12-13T01:00:00.000Z" } },
        "the translations",
      ],
    ];
    for (const [over, part] of cases) {
      expect(planDecision(recorded(NOW - DAY), fingerprint(over), NOW)).toEqual({
        skip: false,
        reason: `changed: ${part}`,
      });
    }
    expect(
      planDecision(
        recorded(NOW - DAY),
        fingerprint({ voices: "new", content: { published: 1, lastChanged: null } }),
        NOW,
      ),
    ).toEqual({ skip: false, reason: "changed: the voices, the prayers, novenas or guides" });
  });

  it("plans in full once a week, changed or not", () => {
    expect(planDecision(recorded(NOW - FULL_PLAN_EVERY_MS + 1), fingerprint(), NOW).skip).toBe(
      true,
    );
    expect(planDecision(recorded(NOW - FULL_PLAN_EVERY_MS), fingerprint(), NOW)).toEqual({
      skip: false,
      reason: "the last full plan is 7 days old or more",
    });
    expect(FULL_PLAN_EVERY_MS).toBe(7 * DAY);
  });

  it("plans when it cannot tell", () => {
    expect(planDecision(null, fingerprint(), NOW)).toEqual({
      skip: false,
      reason: "no full plan is recorded",
    });
    expect(planDecision(recorded(NOW - DAY), null, NOW)).toEqual({
      skip: false,
      reason: "what the plan depends on could not be read",
    });
    for (const at of ["not a time", new Date(NOW + DAY).toISOString()]) {
      expect(planDecision({ at, fingerprint: fingerprint() }, fingerprint(), NOW)).toEqual({
        skip: false,
        reason: "the last full plan's time cannot be used",
      });
    }
  });
});

describe("mayRecordPlan", () => {
  it("records only a full plan that filed everything without an error", () => {
    const full = { dryRun: false, narrowed: false, failed: 0 };
    expect(mayRecordPlan(full, fingerprint())).toBe(true);
    expect(mayRecordPlan({ ...full, dryRun: true }, fingerprint())).toBe(false);
    expect(mayRecordPlan({ ...full, narrowed: true }, fingerprint())).toBe(false);
    expect(mayRecordPlan({ ...full, failed: 1 }, fingerprint())).toBe(false);
    expect(mayRecordPlan(full, null)).toBe(false);
  });
});

describe("the record of the last full plan", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "plan-record-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("lives under .cache, which git ignores", () => {
    expect(path.relative(root, lastPlanFile(root))).toBe(
      path.join(".cache", "pray-along-plan", "last.json"),
    );
    const ignore = readFileSync(path.join(process.cwd(), ".gitignore"), "utf8");
    expect(ignore.split("\n")).toContain(".cache");
  });

  it("reads back what was written, whole", () => {
    expect(readLastPlan(root)).toBeNull();
    const last = recorded(NOW);
    writeLastPlan(root, last);
    expect(readLastPlan(root)).toEqual(last);
    writeLastPlan(root, recorded(NOW + DAY));
    expect(readLastPlan(root)?.at).toBe(new Date(NOW + DAY).toISOString());
  });

  it("is no record at all when it cannot be read", () => {
    mkdirSync(path.dirname(lastPlanFile(root)), { recursive: true });
    for (const text of [
      "",
      "{",
      "null",
      '{"at":"2026-12-14T09:00:00.000Z"}',
      '{"fingerprint":{}}',
    ]) {
      writeFileSync(lastPlanFile(root), text);
      expect(readLastPlan(root), text).toBeNull();
    }
    const broken = { ...recorded(NOW), fingerprint: { ...fingerprint(), voices: 7 } };
    writeFileSync(lastPlanFile(root), JSON.stringify(broken));
    expect(readLastPlan(root)).toBeNull();
  });
});

describe("codeFingerprint", () => {
  let root: string;
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], { stdio: "pipe" })
      .toString()
      .trim();

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "plan-code-"));
    git("init", "-q");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("config", "commit.gpgsign", "false");
    mkdirSync(path.join(root, "voice-engine", "voices"), { recursive: true });
    writeFileSync(path.join(root, "voice-engine", "voices", "registry.json"), '{"a":1}\n');
    writeFileSync(path.join(root, "plan.ts"), "export const x = 1;\n");
    git("add", ".");
    git("commit", "-q", "-m", "first");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("follows the commit, uncommitted changes and the voice registry", () => {
    const first = codeFingerprint(root);
    expect(first.code).toEqual({ head: git("rev-parse", "HEAD"), uncommitted: "" });
    expect(codeFingerprint(root)).toEqual(first);

    writeFileSync(path.join(root, "plan.ts"), "export const x = 2;\n");
    const edited = codeFingerprint(root);
    expect(edited.code.head).toBe(first.code.head);
    expect(edited.code.uncommitted).toMatch(/^[0-9a-f]{64}$/);
    writeFileSync(path.join(root, "plan.ts"), "export const x = 3;\n");
    expect(codeFingerprint(root).code.uncommitted).not.toBe(edited.code.uncommitted);

    git("commit", "-qam", "second");
    const committed = codeFingerprint(root);
    expect(committed.code.head).not.toBe(first.code.head);
    expect(committed.code.uncommitted).toBe("");

    expect(committed.voices).toBe(first.voices);
    writeFileSync(path.join(root, "voice-engine", "voices", "registry.json"), '{"a":2}\n');
    expect(codeFingerprint(root).voices).not.toBe(first.voices);
  });

  it("throws outside a checkout or without the registry", () => {
    rmSync(path.join(root, "voice-engine"), { recursive: true });
    expect(() => codeFingerprint(root)).toThrow();
    const bare = mkdtempSync(path.join(tmpdir(), "plan-bare-"));
    try {
      expect(() => codeFingerprint(bare)).toThrow();
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});

describe("dataFingerprint", () => {
  const db = (row: unknown): FingerprintDb & { $queryRaw: ReturnType<typeof vi.fn> } => ({
    $queryRaw: vi.fn(async () => (row === undefined ? [] : [row])),
  });

  it("reads the published prayers, novenas, guides and finished translations in one query", async () => {
    const client = db({
      published: 1_204,
      contentChanged: new Date("2026-12-10T08:00:00.000Z"),
      done: 351_220,
      translationChanged: new Date("2026-12-11T22:52:00.000Z"),
    });
    expect(await dataFingerprint(client)).toEqual({
      content: { published: 1_204, lastChanged: "2026-12-10T08:00:00.000Z" },
      translations: { done: 351_220, lastChanged: "2026-12-11T22:52:00.000Z" },
    });
    expect(client.$queryRaw).toHaveBeenCalledTimes(1);
    const sql = (client.$queryRaw.mock.calls[0]![0] as TemplateStringsArray).join("?");
    expect(sql).toContain(`"contentType" IN ('PRAYER', 'NOVENA', 'GUIDE') AND "isPublished"`);
    expect(sql).toContain(`max("updatedAt") FROM "PublishedContent"`);
    // Finished translations only: a visitor's page files unfinished ones all day.
    expect(sql).toContain(`FROM "ContentTranslation" WHERE "status" = 'done'`);
    expect(sql).not.toMatch(/max\("updatedAt"\) FROM "ContentTranslation"\s*\)/);
  });

  it("keeps an empty table as no time", async () => {
    expect(
      await dataFingerprint(
        db({ published: 0, contentChanged: null, done: 0, translationChanged: null }),
      ),
    ).toEqual({
      content: { published: 0, lastChanged: null },
      translations: { done: 0, lastChanged: null },
    });
  });

  it("makes the whole fingerprint null when the database cannot be read, so the plan runs", async () => {
    const failing: FingerprintDb = {
      $queryRaw: async () => {
        throw new Error("database: network error");
      },
    };
    expect(await planFingerprint(process.cwd(), failing)).toBeNull();
    expect(await planFingerprint(process.cwd(), db(undefined))).toBeNull();
    const bare = mkdtempSync(path.join(tmpdir(), "plan-bare-"));
    try {
      const fine = db({ published: 1, contentChanged: null, done: 1, translationChanged: null });
      expect(await planFingerprint(bare, fine)).toBeNull();
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});

describe("the planner and the engine", () => {
  const planner = readFileSync(path.join(process.cwd(), "scripts", "pray-along-plan.ts"), "utf8");

  it("decide before anything is planned, and record only after the last language is filed", () => {
    const decided = planner.indexOf("planDecision(readLastPlan(REPO_ROOT)");
    const firstRead = planner.indexOf("prisma.publishedContent.findMany");
    const recordedAt = planner.indexOf("writeLastPlan(REPO_ROOT");
    const lastLog = planner.lastIndexOf("distinct clips");
    expect(decided).toBeGreaterThan(0);
    expect(decided).toBeLessThan(firstRead);
    expect(recordedAt).toBeGreaterThan(lastLog);
    expect(planner).toContain("[voice:plan] nothing changed since ${decision.since}; skipped");
    expect(planner).toContain('else if (arg === "--if-changed") args.ifChanged = true;');
  });

  it("never changes a clip that exists, a listener's included", () => {
    expect(planner).toContain('ON CONFLICT ("key") DO NOTHING');
    expect(planner).not.toMatch(/UPDATE\s+"PrayerAudioClip"|DELETE\s+FROM\s+"PrayerAudioClip"/);
  });

  it("are asked for by the engine's daily plan", () => {
    const worker = readFileSync(path.join(process.cwd(), "voice-engine", "worker.py"), "utf8");
    expect(worker).toContain('[str(tsx), str(plan), "--if-changed"]');
  });
});
