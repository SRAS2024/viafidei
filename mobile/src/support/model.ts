/**
 * A request to Averentium's support desk (POST /support, docs/api-v1.md §7.13): what it may hold,
 * and what the website's answer means.
 */
import { emailAddress } from "@/account/email";
import type { MessageKey } from "@/i18n";
import { storableJournalText } from "@/journal/model";

export const SUPPORT_ADDRESS = "support@averentium.com";

/** The most of each that the desk takes (the website's src/lib/support/fields.ts). */
export const SUPPORT_LIMITS = { name: 120, email: 200, subject: 200, message: 5000 } as const;
const MESSAGE_MIN = 2;

export type SupportField = keyof typeof SUPPORT_LIMITS;
export type SupportWords = Record<SupportField, string>;

/** In the order of the form. A member writes as their account: the first two are not asked for. */
export const SUPPORT_FIELDS: readonly SupportField[] = ["name", "email", "subject", "message"];
export const MEMBERS_FIELDS: readonly SupportField[] = ["subject", "message"];

export const NO_WORDS: SupportWords = { name: "", email: "", subject: "", message: "" };

export const hasWords = (words: SupportWords): boolean =>
  SUPPORT_FIELDS.some((field) => words[field] !== "");

/** What was typed as it is sent, and counted: no space around it, no half of an emoji. */
export const storableSupportText = (text: string): string => storableJournalText(text).trim();

export type SupportProblem = "wrong" | "tooLong";

/** Pure and tested: what stops a request from being sent, by the fields that are asked for. */
export function supportProblems(
  words: SupportWords,
  asked: readonly SupportField[],
): Partial<Record<SupportField, SupportProblem>> {
  const problemOf = (field: SupportField): SupportProblem | null => {
    const text = storableSupportText(words[field]);
    if (text.length > SUPPORT_LIMITS[field]) return "tooLong";
    const right =
      field === "email"
        ? emailAddress(text) !== null
        : text.length >= (field === "message" ? MESSAGE_MIN : 1);
    return right ? null : "wrong";
  };
  return Object.fromEntries(
    asked.flatMap((field) => {
      const problem = problemOf(field);
      return problem ? [[field, problem]] : [];
    }),
  );
}

export type SupportOutcome =
  | { kind: "filed"; number: number | string | null }
  | { kind: "queued" }
  /** Not there. `key` is why; `field` the one the website found wrong. */
  | { kind: "error"; key: MessageKey; field?: SupportField };

/**
 * Pure and tested: what an answer of POST /support means. 201 filed (with its number, which
 * servers from before 1.4 send as text), 202 queued, 400 a field, 429 rate/busy, else try later.
 */
export function supportOutcome(status: number, json: unknown): SupportOutcome {
  const body = (json ?? {}) as Record<string, unknown>;
  switch (status) {
    case 201: {
      const { number } = body;
      const told = typeof number === "number" || (typeof number === "string" && number !== "");
      return { kind: "filed", number: told ? number : null };
    }
    case 202:
      return { kind: "queued" };
    case 400: {
      const field = SUPPORT_FIELDS.find((f) => f === body.field);
      return field
        ? { kind: "error", key: `site:support.error.${field}`, field }
        : { kind: "error", key: "site:support.error.server" };
    }
    case 429:
      return {
        kind: "error",
        key: body.outcome === "busy" ? "site:support.error.busy" : "site:support.error.rate",
      };
    default:
      return { kind: "error", key: "site:support.error.server" };
  }
}
