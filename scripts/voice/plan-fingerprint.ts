/**
 * Whether the pray-along planner (scripts/pray-along-plan.ts) has anything new to file.
 *
 * The voice engine runs the planner once a day when it is idle (voice-engine/worker.py,
 * `--if-changed`). A full plan builds every prayer, novena day and guide in 13 languages,
 * about 45 minutes of work and some 0.3 GB read from the database, and most days it files
 * nothing new. What a plan files depends only on:
 *   - the code: the checkout's commit and any uncommitted change to it (the data
 *     migrations are commits too);
 *   - the voices: voice-engine/voices/registry.json;
 *   - the prayers, novenas and guides: how many are published, and when any last changed;
 *   - the finished translations: how many there are, and when any last changed. Only
 *     finished ones are read for a script, and a visitor's page files unfinished ones all
 *     day, so those are left out.
 * With `--if-changed` the planner compares those with the ones a full plan recorded
 * after it had filed everything. It plans in full when any differs, when that plan is
 * seven days old or more, or when either cannot be read. A clip a listener asks for never
 * waits for a plan: the site files it at once (src/lib/pray-along/store.ts).
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

/** A full plan runs at least this often, changed or not. */
export const FULL_PLAN_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

export interface PlanFingerprint {
  /** The checkout's commit, and a hash of its uncommitted changes ("" when there are none). */
  code: { head: string; uncommitted: string };
  /** sha256 of voice-engine/voices/registry.json. */
  voices: string;
  /** Published prayers, novenas and guides, and the last change to any of them. */
  content: { published: number; lastChanged: string | null };
  /** Finished translations, and the last change to any of them. */
  translations: { done: number; lastChanged: string | null };
}

/** What the last full plan recorded: when it started, and what it planned from. */
export interface LastPlan {
  at: string;
  fingerprint: PlanFingerprint;
}

export type PlanDecision = { skip: true; since: string } | { skip: false; reason: string };

/** Where the last full plan is recorded (git-ignored, under .cache). */
export function lastPlanFile(root: string): string {
  return path.join(root, ".cache", "pray-along-plan", "last.json");
}

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

function isFingerprint(value: unknown): value is PlanFingerprint {
  const f = value as PlanFingerprint | null;
  return (
    !!f &&
    typeof f.code?.head === "string" &&
    typeof f.code.uncommitted === "string" &&
    typeof f.voices === "string" &&
    typeof f.content?.published === "number" &&
    (typeof f.content.lastChanged === "string" || f.content.lastChanged === null) &&
    typeof f.translations?.done === "number" &&
    (typeof f.translations.lastChanged === "string" || f.translations.lastChanged === null)
  );
}

/** The last full plan, or null when none is recorded or the record cannot be read. */
export function readLastPlan(root: string): LastPlan | null {
  try {
    const last = JSON.parse(readFileSync(lastPlanFile(root), "utf8")) as Partial<LastPlan>;
    return typeof last.at === "string" && isFingerprint(last.fingerprint)
      ? { at: last.at, fingerprint: last.fingerprint }
      : null;
  } catch {
    return null;
  }
}

/** Records a full plan. Written whole and then renamed, so a reader never sees half. */
export function writeLastPlan(root: string, last: LastPlan): void {
  const file = lastPlanFile(root);
  mkdirSync(path.dirname(file), { recursive: true });
  const partial = `${file}.${process.pid}.tmp`;
  writeFileSync(partial, `${JSON.stringify(last, null, 2)}\n`);
  renameSync(partial, file);
}

/** The code and voices a plan is made from. Throws when git or the registry cannot be read. */
export function codeFingerprint(root: string): Pick<PlanFingerprint, "code" | "voices"> {
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, "--no-optional-locks", ...args], {
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 512 * 1024 * 1024,
    });
  const head = git("rev-parse", "HEAD").toString("utf8").trim();
  const diff = git("diff", "HEAD", "--binary", "--no-ext-diff", "--no-textconv", "--no-color");
  return {
    code: { head, uncommitted: diff.length ? sha256(diff) : "" },
    voices: sha256(readFileSync(path.join(root, "voice-engine", "voices", "registry.json"))),
  };
}

/** The smallest part of a Prisma client the data fingerprint needs. */
export interface FingerprintDb {
  $queryRaw<T = unknown>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
}

/** The prayers, novenas, guides and translations a plan reads, in one round trip. */
export async function dataFingerprint(
  db: FingerprintDb,
): Promise<Pick<PlanFingerprint, "content" | "translations">> {
  const rows = await db.$queryRaw<
    Array<{
      published: number;
      contentChanged: Date | null;
      done: number;
      translationChanged: Date | null;
    }>
  >`
    SELECT
      (SELECT count(*)::int FROM "PublishedContent"
        WHERE "contentType" IN ('PRAYER', 'NOVENA', 'GUIDE') AND "isPublished") AS "published",
      (SELECT max("updatedAt") FROM "PublishedContent"
        WHERE "contentType" IN ('PRAYER', 'NOVENA', 'GUIDE')) AS "contentChanged",
      (SELECT count(*)::int FROM "ContentTranslation" WHERE "status" = 'done') AS "done",
      (SELECT max("updatedAt") FROM "ContentTranslation"
        WHERE "status" = 'done') AS "translationChanged"`;
  const row = rows[0];
  if (!row) throw new Error("the fingerprint query returned no row");
  return {
    content: {
      published: Number(row.published),
      lastChanged: row.contentChanged ? new Date(row.contentChanged).toISOString() : null,
    },
    translations: {
      done: Number(row.done),
      lastChanged: row.translationChanged ? new Date(row.translationChanged).toISOString() : null,
    },
  };
}

/** Everything a plan depends on, or null when any of it cannot be read (then: plan). */
export async function planFingerprint(
  root: string,
  db: FingerprintDb,
): Promise<PlanFingerprint | null> {
  try {
    return { ...codeFingerprint(root), ...(await dataFingerprint(db)) };
  } catch {
    return null;
  }
}

/** Which parts of a plan's inputs differ between two fingerprints, in plain words. */
export function changedParts(before: PlanFingerprint, now: PlanFingerprint): string[] {
  const parts: string[] = [];
  if (before.code.head !== now.code.head || before.code.uncommitted !== now.code.uncommitted) {
    parts.push("the code");
  }
  if (before.voices !== now.voices) parts.push("the voices");
  if (
    before.content.published !== now.content.published ||
    before.content.lastChanged !== now.content.lastChanged
  ) {
    parts.push("the prayers, novenas or guides");
  }
  if (
    before.translations.done !== now.translations.done ||
    before.translations.lastChanged !== now.translations.lastChanged
  ) {
    parts.push("the translations");
  }
  return parts;
}

/** Skip only when nothing a plan depends on changed since a full plan under 7 days old. */
export function planDecision(
  last: LastPlan | null,
  now: PlanFingerprint | null,
  nowMs: number,
): PlanDecision {
  if (!now) return { skip: false, reason: "what the plan depends on could not be read" };
  if (!last) return { skip: false, reason: "no full plan is recorded" };
  const age = nowMs - Date.parse(last.at);
  if (!(age >= 0)) return { skip: false, reason: "the last full plan's time cannot be used" };
  if (age >= FULL_PLAN_EVERY_MS) {
    return { skip: false, reason: "the last full plan is 7 days old or more" };
  }
  const changed = changedParts(last.fingerprint, now);
  if (changed.length > 0) return { skip: false, reason: `changed: ${changed.join(", ")}` };
  return { skip: true, since: last.at };
}

/**
 * Whether a run may be recorded as the last full plan: it planned every language, voice
 * and kind, filed what it planned (not a dry run), built every script it tried, and read
 * its fingerprint before it began.
 */
export function mayRecordPlan(
  run: { dryRun: boolean; narrowed: boolean; failed: number },
  fingerprint: PlanFingerprint | null,
): fingerprint is PlanFingerprint {
  return !run.dryRun && !run.narrowed && run.failed === 0 && fingerprint !== null;
}
