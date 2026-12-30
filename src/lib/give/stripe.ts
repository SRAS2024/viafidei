/**
 * The few Stripe API calls gifts need, over plain HTTPS (no SDK): the separate "Via Fidei"
 * Stripe account (never Averentium LLC's, which is Help's), the secret key from
 * STRIPE_SECRET_KEY, never logged and never sent anywhere but api.stripe.com. Every write carries an Idempotency-Key, so a retry never makes a
 * second charge or refund. Nothing here returns Stripe's error message or decline code
 * to a caller that could pass it to a browser: only the facts the guard needs.
 */

export const STRIPE_API = "https://api.stripe.com";
/** Pinned so a change in the account's default API version never changes these shapes. */
export const STRIPE_API_VERSION = "2025-09-30.clover";
const TIMEOUT_MS = 20_000;

export type StripeConfig = { secretKey: string; publishableKey: string | null };

/** The Via Fidei Stripe account's keys, or null until the secret key is set. */
export function readStripeConfig(env: NodeJS.ProcessEnv = process.env): StripeConfig | null {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(secretKey)) return null;
  const publishable = env.STRIPE_PUBLISHABLE_KEY?.trim();
  return {
    secretKey,
    publishableKey:
      publishable && /^pk_(live|test)_[A-Za-z0-9]{10,}$/.test(publishable) ? publishable : null,
  };
}

type Params = Record<string, unknown>;

/** Stripe's form encoding: nested objects as a[b][c]=v, arrays as a[0]=v. */
export function encodeStripeParams(params: Params, prefix = ""): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== null && typeof item === "object") {
          parts.push(encodeStripeParams(item as Params, `${name}[${index}]`));
        } else {
          parts.push(
            `${encodeURIComponent(`${name}[${index}]`)}=${encodeURIComponent(String(item))}`,
          );
        }
      });
    } else if (typeof value === "object") {
      const nested = encodeStripeParams(value as Params, name);
      if (nested) parts.push(nested);
    } else {
      parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.filter(Boolean).join("&");
}

export type StripeError = {
  type: string;
  code: string | null;
  declineCode: string | null;
  /** On a declined confirmation, the PaymentIntent as it now stands. */
  paymentIntent: StripeObject | null;
  paymentMethod: StripeObject | null;
};

export type StripeObject = Record<string, unknown>;

export type StripeResult =
  | { ok: true; status: number; body: StripeObject }
  | { ok: false; status: number; error: StripeError };

export type StripeFetch = typeof fetch;

/** One call. Never throws: a network failure is an answer with status 0. */
export async function stripeRequest(
  config: StripeConfig,
  method: "GET" | "POST",
  path: string,
  params: Params = {},
  options: { idempotencyKey?: string; fetchImpl?: StripeFetch; timeoutMs?: number } = {},
): Promise<StripeResult> {
  const encoded = encodeStripeParams(params);
  const url =
    method === "GET" && encoded ? `${STRIPE_API}${path}?${encoded}` : `${STRIPE_API}${path}`;
  const headers: Record<string, string> = {
    authorization: `Bearer ${config.secretKey}`,
    "stripe-version": STRIPE_API_VERSION,
    "user-agent": "ViaFidei-Give/1",
  };
  if (method === "POST") headers["content-type"] = "application/x-www-form-urlencoded";
  if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
  try {
    const response = await (options.fetchImpl ?? fetch)(url, {
      method,
      headers,
      body: method === "POST" ? encoded : undefined,
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    let json: StripeObject = {};
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === "object") json = parsed as StripeObject;
    } catch {
      // Judged by status alone.
    }
    if (response.ok) return { ok: true, status: response.status, body: json };
    const raw = (json.error ?? {}) as StripeObject;
    return {
      ok: false,
      status: response.status,
      error: {
        type: typeof raw.type === "string" ? raw.type : "api_error",
        code: typeof raw.code === "string" ? raw.code : null,
        declineCode: typeof raw.decline_code === "string" ? raw.decline_code : null,
        paymentIntent:
          raw.payment_intent && typeof raw.payment_intent === "object"
            ? (raw.payment_intent as StripeObject)
            : null,
        paymentMethod:
          raw.payment_method && typeof raw.payment_method === "object"
            ? (raw.payment_method as StripeObject)
            : null,
      },
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: {
        type: "network",
        code: null,
        declineCode: null,
        paymentIntent: null,
        paymentMethod: null,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/** A string field of a Stripe object, or null. */
export function str(object: StripeObject | null | undefined, key: string): string | null {
  const value = object?.[key];
  return typeof value === "string" ? value : null;
}

/** An integer field of a Stripe object, or null. */
export function int(object: StripeObject | null | undefined, key: string): number | null {
  const value = object?.[key];
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/** A nested object of a Stripe object (an expanded field), or null when it is only an id. */
export function obj(object: StripeObject | null | undefined, key: string): StripeObject | null {
  const value = object?.[key];
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as StripeObject)
    : null;
}

/** The id of a field that is either an id or an expanded object. */
export function idOf(object: StripeObject | null | undefined, key: string): string | null {
  const value = object?.[key];
  if (typeof value === "string") return value;
  return str(obj(object, key), "id");
}

/** What a card PaymentMethod says about how it was paid: never its number. */
export function cardFacts(paymentMethod: StripeObject | null): {
  fingerprint: string | null;
  method: string | null;
  brand: string | null;
} {
  if (!paymentMethod) return { fingerprint: null, method: null, brand: null };
  const type = str(paymentMethod, "type");
  const card = obj(paymentMethod, "card");
  const wallet = str(obj(card, "wallet"), "type");
  const method =
    type === "card"
      ? wallet === "apple_pay" || wallet === "google_pay" || wallet === "link"
        ? wallet
        : "card"
      : type === "link"
        ? "link"
        : type
          ? "other"
          : null;
  return { fingerprint: str(card, "fingerprint"), method, brand: str(card, "brand") };
}
