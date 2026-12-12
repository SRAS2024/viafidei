/**
 * The Agreement on a later day: simulated versions over the real text, with the database
 * rows that go with them, for what members are told about an update. A version that went
 * out cannot be used for this, since each is material or not for good and members meet
 * either the acceptance page or the notice: a test says here which versions there are.
 *
 *   const day = vi.hoisted(() => ({ versions: [], … }));
 *   vi.mock("@/lib/legal/agreement", async (importOriginal) =>
 *     (await import("../helpers/agreement-versions")).simulatedAgreement(await importOriginal(), day));
 *   vi.mock("@/lib/db/client", async () => ({
 *     prisma: (await import("../helpers/agreement-versions")).agreementDb(day) }));
 */
import { createHash } from "node:crypto";

type Agreement = typeof import("@/lib/legal/agreement");

export interface PublishedVersion {
  /** An ISO day; it takes effect on that day. */
  version: string;
  material: boolean;
  /** One summary for every language (as 2026-12-06 was stored), or one per language. */
  summary: string | null | Record<string, string>;
}

export interface AgreementDay {
  /** Every version published so far, oldest first: the last is the current one. */
  versions: PublishedVersion[];
  acceptances: { userId: string; version: string; platform?: "web" | "ios" | "android" }[];
  /** Tables the database cannot read. */
  broken: ("versions" | "acceptances")[];
}

export const shaOf = (version: string): string =>
  createHash("sha256").update(`Via Fidei Agreement ${version}`).digest("hex");

const summaryIn = (one: PublishedVersion, locale: string): string | null =>
  one.summary === null || typeof one.summary === "string"
    ? one.summary
    : (one.summary[locale] ?? null);

/** The Agreement's module with the simulated versions in place of its own. */
export function simulatedAgreement(actual: Agreement, day: AgreementDay): Agreement {
  const current = () => day.versions.at(-1)!;
  return {
    ...actual,
    get AGREEMENT_VERSION() {
      return current().version as Agreement["AGREEMENT_VERSION"];
    },
    get AGREEMENT_EFFECTIVE_DATE() {
      return current().version as Agreement["AGREEMENT_EFFECTIVE_DATE"];
    },
    get AGREEMENT_MATERIAL() {
      return current().material as Agreement["AGREEMENT_MATERIAL"];
    },
    get AGREEMENT_EARLIER_VERSIONS() {
      return day.versions
        .slice(0, -1)
        .reverse()
        .map(({ version, material }) => ({ version, material }));
    },
    englishAgreement: () => ({
      ...actual.englishAgreement(),
      version: current().version,
      effectiveDate: current().version,
      sha256: shaOf(current().version),
    }),
    currentAgreement: (locale: string) => ({
      ...actual.currentAgreement(locale),
      version: current().version,
      effectiveDate: current().version,
      sha256: shaOf(current().version),
      material: current().material,
      changeSummary: summaryIn(current(), locale),
    }),
  };
}

type Between = { gt?: string; lt?: string };

/** The two tables' rows, answering the queries the site makes of them. */
export function agreementDb(day: AgreementDay) {
  const readable = (table: "versions" | "acceptances") => {
    if (day.broken.includes(table)) throw new Error(`${table} unreadable`);
  };
  const accepted = (userId: string) =>
    day.acceptances
      .filter((one) => one.userId === userId)
      .map((one, i) => ({
        version: one.version,
        sha256: shaOf(one.version),
        platform: one.platform ?? "web",
        acceptedAt: new Date(Date.UTC(2027, 0, 1 + i)),
      }));
  return {
    agreementVersion: {
      findMany: async ({
        where,
      }: {
        where: { locale: string | { in: string[] }; version?: Between };
      }) => {
        readable("versions");
        const locales = typeof where.locale === "string" ? [where.locale] : where.locale.in;
        return day.versions
          .filter(({ version }) => !where.version?.gt || version > where.version.gt)
          .filter(({ version }) => !where.version?.lt || version < where.version.lt)
          .flatMap((one) =>
            locales.map((locale) => ({
              version: one.version,
              locale,
              sha256: shaOf(one.version),
              material: one.material,
              effectiveAt: new Date(`${one.version}T00:00:00.000Z`),
              changeSummary: summaryIn(one, locale),
            })),
          );
      },
    },
    agreementAcceptance: {
      findMany: async ({
        where,
      }: {
        where: { userId: string; OR: { version: string; sha256: string }[] };
      }) => {
        readable("acceptances");
        return accepted(where.userId)
          .filter((row) =>
            where.OR.some((one) => one.version === row.version && one.sha256 === row.sha256),
          )
          .sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime());
      },
      findFirst: async ({ where }: { where: { userId: string } }) => {
        readable("acceptances");
        return accepted(where.userId).sort((a, b) => b.version.localeCompare(a.version))[0] ?? null;
      },
    },
  };
}
