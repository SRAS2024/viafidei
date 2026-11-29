/**
 * Migration 0191 puts Blessed Trinity, Jacksonville, at the address its parish and diocese
 * give. What it stores must be what parish-verified.ts holds (which every worker lane keeps),
 * the key and subtitle the application computes, and it must change the row only while it
 * still holds the computed street and postcode.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parishAddressKeyForPayload } from "@/lib/admin-worker/parish-address";
import {
  VERIFIED_PARISHES,
  isVerifiedParish,
  withVerifiedParishFields,
  withoutVerifiedParishChanges,
} from "@/lib/admin-worker/parish-verified";
import { validatePayload } from "@/lib/checklist";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";

const NAME = "0191_blessed_trinity_jacksonville_at_its_own_address";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");
const SLUG = "blessed-trinity-catholic-church-jacksonville";
const verified = VERIFIED_PARISHES.get(SLUG)!;

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable, bounds its locks and removes nothing", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/DELETE|isPublished|DROP/);
    expect(sql).toContain(`content."slug" = '${SLUG}'`);
    expect(sql).toContain(`content."payload"->>'address' = 'Oregan Lane'`);
    expect(sql).toContain(`content."payload"->>'postalCode' = '33216'`);
  });

  it("stores exactly the confirmed values the worker's lanes keep", () => {
    const stored = sql.match(/\|\| '(\{"address"[^']*\})'::jsonb/);
    expect(stored).not.toBeNull();
    const fields = JSON.parse(stored![1]!) as Record<string, unknown>;
    const { addressKey, ...rest } = fields;
    // The confirmed fields' names are stamped by 0160 (parish-confirmed.ts).
    const { verifiedFields, ...values } = verified.fields;
    expect(rest).toEqual(values);
    const stamp = readFileSync(
      join(
        process.cwd(),
        "prisma",
        "migrations",
        "0160_parish_verification_kept_internal",
        "migration.sql",
      ),
      "utf8",
    ).match(/'\{"verifiedFields": (\[[^\]]*\])\}'::jsonb/);
    expect(JSON.parse(stamp![1]!)).toEqual(verifiedFields);
    expect(addressKey).toBe(parishAddressKeyForPayload({ ...verified.fields }));
    expect(sql).toContain(`"addressKey" = '${String(addressKey)}'`);
    expect(verified.fields).toMatchObject({
      address: "10472 Beach Boulevard",
      postalCode: "32246",
      phone: "(904) 641-1414",
      email: "office@btccjax.org",
      website: "https://btccjax.org",
    });
    for (const source of [
      "https://btccjax.org",
      "https://dosafl.com/parish/blessed-trinity-catholic-church/",
    ]) {
      expect(verified.sources).toContain(source);
      expect(sql).toContain(source);
    }
  });

  it("writes the subtitle the application writes, and a payload the schema accepts", () => {
    const subtitle = generateContentSubtitle({
      contentType: "PARISH",
      title: "Blessed Trinity Catholic Church",
      fields: { ...verified.fields },
    });
    expect(sql).toContain(`THEN '${subtitle}'`);
    const payload = {
      slug: SLUG,
      title: "Blessed Trinity Catholic Church",
      ...verified.fields,
      citations: verified.sources,
    };
    expect(validatePayload("PARISH", payload).ok).toBe(true);
  });

  it("keeps the confirmed values whatever a lane proposes, and nothing else", () => {
    expect(isVerifiedParish(SLUG)).toBe(true);
    expect(isVerifiedParish("blessed-trinity-cleveland")).toBe(false);
    const proposed = withVerifiedParishFields(SLUG, {
      address: "Oregan Lane",
      postalCode: "33216",
      massTimes: "Sunday 8:00",
    });
    expect(proposed).toMatchObject({
      address: "10472 Beach Boulevard",
      postalCode: "32246",
      massTimes: "Sunday 8:00",
    });
    expect(withoutVerifiedParishChanges(SLUG, { phone: "904.641.1414", massTimes: "x" })).toEqual({
      massTimes: "x",
    });
    const other = { address: "Elsewhere" };
    expect(withVerifiedParishFields("another-parish", other)).toBe(other);
  });
});
