/**
 * Migration 0192 brings the live sacraments, Confession guide and Divine Mercy Novena to
 * what their curated knowledge now says, so the curated sync finds nothing to change.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { findCuratedEntry, validatePayload } from "@/lib/checklist";
import { sacramentKnowledge } from "@/lib/checklist/knowledge/sacraments";

const NAME = "0192_sacraments_confession_and_the_divine_mercy_novena_as_asked";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");
const sqlString = (v: string) => `'${v.replace(/'/g, "''")}'`;
const OLD = "See the parish RCIA / OCIA office or your pastor for catechetical preparation.";

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/DELETE|isPublished|DROP/);
  });

  it("gives each sacrament its own preparation, only where the shared sentence still stands", () => {
    const preparations = sacramentKnowledge.map((e) => String(e.payload.preparation));
    expect(new Set(preparations).size).toBe(7);
    for (const entry of sacramentKnowledge) {
      expect(entry.payload.preparation).not.toBe(OLD);
      expect(validatePayload("SACRAMENT", entry.payload).ok).toBe(true);
      expect(sql).toContain(
        `(${sqlString(entry.slug)}, ${sqlString(String(entry.payload.preparation))})`,
      );
    }
    expect(sql).toContain(`content."payload"->>'preparation' = ${sqlString(OLD)}`);
    const prep = (slug: string) => String(findCuratedEntry("SACRAMENT", slug)!.payload.preparation);
    expect(prep("anointing-of-the-sick")).toMatch(
      /parish priest.*In danger of death, call any Catholic priest at once/s,
    );
    expect(prep("holy-orders")).toMatch(/pastor.*vocation director/s);
    expect(prep("matrimony")).toMatch(/marriage preparation staff.*well in advance/s);
    for (const slug of ["baptism", "confirmation", "eucharist"]) {
      expect(prep(slug)).toMatch(
        /Order of Christian Initiation of Adults \(OCIA\).*local parish|local parish about the Order of Christian Initiation/s,
      );
    }
  });

  it("offers the Confession guide's closing words, keeping the step", () => {
    const entry = findCuratedEntry("GUIDE", "how-to-go-to-confession")!;
    const step = (entry.payload.steps as Array<{ order: number; body: string }>)[4]!;
    expect(step.order).toBe(5);
    expect(step.body).toContain(
      "you may close with: 'For these sins and all the sins of my life, I am truly sorry.'",
    );
    expect(step.body).toContain("Confess every mortal sin you are aware of");
    expect(step.body).not.toContain("past life");
    expect(sql).toContain(`to_jsonb(${sqlString(step.body)}::text)`);
    expect(sql).toContain("the sins of my past life, I am sorry.");
  });

  it("links each novena day to that day's page on the Marian Fathers' site", () => {
    const entry = findCuratedEntry("NOVENA", "divine-mercy-novena")!;
    expect(validatePayload("NOVENA", entry.payload).ok).toBe(true);
    expect(entry.payload.dayTitlesAreIntentions).toBe(true);
    const days = entry.payload.days as Array<{
      title: string;
      authorizedTextUrl: string;
      prayerText: string;
    }>;
    const ordinals = [
      "first",
      "second",
      "third",
      "fourth",
      "fifth",
      "sixth",
      "seventh",
      "eighth",
      "ninth",
    ];
    days.forEach((day, i) => {
      expect(day.authorizedTextUrl).toBe(
        `https://thedivinemercy.org/message/devotions/novena/${ordinals[i]}day`,
      );
      expect(sql).toContain(sqlString(day.authorizedTextUrl));
      expect(sql).toContain(`'{days,${i},title}' = ${sqlString(day.title)}`);
      // Each day still prays the whole chaplet.
      expect(day.prayerText).toContain("Eternal Father");
    });
  });
});
