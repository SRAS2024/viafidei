import { z } from "zod";
import { visibleText } from "@/lib/content-shared/plain-text";
import { secondsUntil } from "@/lib/http";
import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { logger } from "@/lib/observability";
import {
  SUPPORT_LIMITS,
  type SupportChannel,
  type SupportField,
  type SupportOutcome,
} from "./fields";
import { takeSupportAllowance } from "./limits";
import { submitSupportRequest, supportRequestId, type SubmitResult } from "./outbox";

/**
 * One support request, from whichever door it came in (the Support page, or the apps'
 * /api/v1/support), once that door's own checks have passed: the fields are checked,
 * the allowances taken, and the request stored and sent.
 *
 * A signed-in member's name, address and language come from their account, never from
 * what was typed, so a reply always goes to the account's own address.
 */

export type SupportMember = {
  id: string;
  name: string;
  email: string;
  language: string;
};

export type SupportAnswer = {
  outcome: SupportOutcome;
  number?: string | null;
  field?: SupportField;
  /** For "rate" and "busy": when the limit that refused starts again. */
  retryAfterSeconds?: number;
};

// Control characters a person never types, except the line breaks a message keeps.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** As typed, without those, and without half of an emoji, which the database refuses. */
const typed = (v: string) => v.replace(CONTROL, "").toWellFormed();

const line = (max: number) =>
  z
    .string()
    .transform((v) => visibleText(typed(v).replace(/[\r\n\t]+/g, " ")))
    .pipe(z.string().min(1).max(max));

const fieldsSchema = z.object({
  name: line(SUPPORT_LIMITS.name),
  email: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().max(SUPPORT_LIMITS.email).email()),
  subject: line(SUPPORT_LIMITS.subject),
  message: z
    .string()
    .transform((v) => visibleText(typed(v).replace(/\r\n?/g, "\n")))
    .pipe(z.string().min(SUPPORT_LIMITS.messageMin).max(SUPPORT_LIMITS.message)),
});

export type SupportFields = z.infer<typeof fieldsSchema>;

const FIELD_ORDER: readonly SupportField[] = ["name", "email", "subject", "message"];

/** The fields as typed, checked; or the first one (in the form's order) that is wrong. */
export function checkSupportFields(
  raw: Record<SupportField, unknown>,
): { ok: true; fields: SupportFields } | { ok: false; field: SupportField } {
  const parsed = fieldsSchema.safeParse({
    name: typeof raw.name === "string" ? raw.name : "",
    email: typeof raw.email === "string" ? raw.email : "",
    subject: typeof raw.subject === "string" ? raw.subject : "",
    message: typeof raw.message === "string" ? raw.message : "",
  });
  if (parsed.success) return { ok: true, fields: parsed.data };
  const wrong = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
  const field = FIELD_ORDER.find((name) => wrong.has(name)) ?? "message";
  return { ok: false, field };
}

function deskFieldToOurs(field: string | null): SupportField | undefined {
  return FIELD_ORDER.find((name) => name === field);
}

function answerFrom(result: SubmitResult): SupportAnswer {
  switch (result.outcome) {
    case "filed":
      return { outcome: "filed", number: result.number };
    case "queued":
      return { outcome: "queued" };
    case "rate":
      return { outcome: "rate", retryAfterSeconds: result.retryAfterSeconds };
    case "invalid": {
      const field = deskFieldToOurs(result.field);
      return field ? { outcome: "invalid", field } : { outcome: "server" };
    }
    default:
      return { outcome: "server" };
  }
}

export async function processSupportRequest(input: {
  raw: Record<SupportField, unknown>;
  member: SupportMember | null;
  /** The connection's address for the limits ("unknown" when it cannot be told). */
  ip: string;
  /** The same, as it goes to the desk: null when it cannot be told. */
  visitorIp: string | null;
  /** The browser's or app's User-Agent, passed to the desk for its abuse checks. */
  userAgent?: string | null;
  channel: SupportChannel;
  locale: Locale;
  formNonce?: string | null;
  /** The app's own id for this request, the same when it sends it again (supportRequestId). */
  clientId?: string | null;
  requestId?: string;
}): Promise<SupportAnswer> {
  const { member } = input;
  const raw = member
    ? { ...input.raw, name: member.name || member.email, email: member.email }
    : input.raw;
  const checked = checkSupportFields(raw);
  if (!checked.ok) return { outcome: "invalid", field: checked.field };

  const id = input.clientId
    ? supportRequestId({ clientId: input.clientId, channel: input.channel, ...checked.fields })
    : null;
  const allowance = await takeSupportAllowance({
    ip: input.ip,
    email: checked.fields.email,
    userId: member?.id ?? null,
    formNonce: input.formNonce ?? null,
    sameRequest: id,
  });
  if (!allowance.ok) {
    const log = allowance.reason === "site_daily_cap" ? logger.error : logger.warn;
    log("support.request.refused", { requestId: input.requestId, reason: allowance.reason });
    if (allowance.reason === "form_reused") return { outcome: "retry" };
    return {
      outcome: allowance.reason === "site_daily_cap" ? "busy" : "rate",
      retryAfterSeconds: secondsUntil(allowance.resetAt),
    };
  }

  const locale =
    member && isSupportedLocale(member.language) ? (member.language as Locale) : input.locale;
  const result = await submitSupportRequest({
    ...checked.fields,
    locale,
    userId: member?.id ?? null,
    visitorIp: input.visitorIp,
    userAgent: input.userAgent ?? null,
    channel: input.channel,
    id,
  });
  return answerFrom(result);
}

/** How long the desk is left alone when it refused a request without saying for how long. */
const DESK_WAIT_SECONDS = 60;

/** The headers of an answer, for both doors: never stored, and a 429 says when to come back. */
export function headersFor(answer: SupportAnswer): Record<string, string> {
  return statusFor(answer.outcome) === 429
    ? {
        "Cache-Control": "no-store",
        "Retry-After": String(answer.retryAfterSeconds ?? DESK_WAIT_SECONDS),
      }
    : { "Cache-Control": "no-store" };
}

/** HTTP status for an outcome, for both doors. */
export function statusFor(outcome: SupportOutcome): number {
  switch (outcome) {
    case "filed":
      return 201;
    case "queued":
      return 202;
    case "invalid":
    case "retry":
      return 400;
    case "rate":
    case "busy":
      return 429;
    default:
      return 503;
  }
}
