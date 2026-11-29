import { isGiftAmount } from "./fee";
import { GIVE_EMAIL_MAX } from "./config";

/**
 * The Give page's request to start a gift, read strictly: anything unexpected is
 * refused as a whole ("invalid"), and nothing from it is echoed back. The guard fields
 * are read separately (@/lib/give/form-guard).
 */

export type GiveBody = {
  giftCents: number;
  coverFee: boolean;
  email: string | null;
  paymentMethodId: string;
  radarSession: string | null;
  formToken: unknown;
  formProof: unknown;
  trap: unknown;
};

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;

export const GIVE_BODY_MAX_BYTES = 4_096;

export function parseGiveBody(json: unknown): GiveBody | { invalid: string } {
  if (!json || typeof json !== "object" || Array.isArray(json)) return { invalid: "body" };
  const body = json as Record<string, unknown>;
  const allowed = new Set([
    "giftCents",
    "coverFee",
    "email",
    "paymentMethod",
    "radarSession",
    "formToken",
    "formProof",
    "website",
  ]);
  for (const key of Object.keys(body)) if (!allowed.has(key)) return { invalid: key };
  if (!isGiftAmount(body.giftCents)) return { invalid: "giftCents" };
  if (typeof body.coverFee !== "boolean") return { invalid: "coverFee" };
  let email: string | null = null;
  if (body.email !== undefined && body.email !== null && body.email !== "") {
    if (typeof body.email !== "string") return { invalid: "email" };
    const trimmed = body.email.trim();
    if (trimmed.length > GIVE_EMAIL_MAX || !EMAIL_PATTERN.test(trimmed))
      return { invalid: "email" };
    email = trimmed;
  }
  if (
    typeof body.paymentMethod !== "string" ||
    !/^pm_[A-Za-z0-9]{8,64}$/.test(body.paymentMethod)
  ) {
    return { invalid: "paymentMethod" };
  }
  let radarSession: string | null = null;
  if (body.radarSession !== undefined && body.radarSession !== null) {
    if (typeof body.radarSession !== "string" || !/^[A-Za-z0-9_]{4,255}$/.test(body.radarSession)) {
      return { invalid: "radarSession" };
    }
    radarSession = body.radarSession;
  }
  return {
    giftCents: body.giftCents,
    coverFee: body.coverFee,
    email,
    paymentMethodId: body.paymentMethod,
    radarSession,
    formToken: body.formToken,
    formProof: body.formProof,
    trap: body.website,
  };
}

/** The HTTP status for each outcome the page reads. */
export function giveStatusFor(outcome: string): number {
  switch (outcome) {
    case "succeeded":
      return 201;
    case "processing":
    case "requires_action":
      return 202;
    case "declined":
      return 402;
    case "invalid":
    case "retry":
      return 400;
    case "rate":
      return 429;
    default:
      return 503;
  }
}
