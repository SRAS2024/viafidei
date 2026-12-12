import { logger } from "../observability/logger";
import type { RatePolicyName } from "./rate-limit";

/**
 * Centralised reporting hooks for the two-tier security model:
 *
 *   * Suspicious Activity — warning signs. The admin password failed
 *     more than three times in a row, sustained client tamper probing,
 *     unusual admin-route scanning, etc. Sends a Suspicious Activity
 *     email and writes a SecurityEvent row classified as "Suspicious".
 *     Never includes a ban link.
 *
 *   * Security Breach — active or attempted attack. SQL injection
 *     payloads, brute-force runs, attempts to insert content outside
 *     the content factory, attempts to set publicRenderReady without
 *     strict QA. Sends a Security Breach email (with a signed ban link
 *     when a device credential is available) and writes a SecurityEvent
 *     row classified as "Breach".
 *
 * Both paths:
 *   1. Always log first (logging never throws).
 *   2. Dedup within a short window so a single misbehaving client
 *      cannot flood the admin mailbox.
 *   3. Write the SecurityEvent row and update its flags after the
 *      email + ban-token side effects settle.
 *   4. Dynamic-import the email + db modules so this file stays
 *      edge-safe and can be invoked from middleware.
 */

export type SecurityEventInput = {
  /** Short machine-readable kind (e.g. "client_tamper", "admin_unauth_attempt"). */
  kind: string;
  /** Human-readable summary mailed to the admin. */
  summary: string;
  ipAddress?: string;
  userAgent?: string;
  route?: string;
  /** Raw device credential cookie — fingerprinted before persistence. */
  deviceCredential?: string;
  city?: string;
  region?: string;
  country?: string;
  attemptedAccountOrRoute?: string;
  recommendedAction?: string;
  httpMethod?: string;
  attemptedAction?: string;
  accountId?: string;
  adminAccount?: boolean;
  requestId?: string;
  detail?: Record<string, string>;
  /**
   * Who says it happened. "server" (the default): this server saw it. "client": a browser
   * reported it (the admin pages' tamper detector) and nothing here can confirm it, so it
   * is deduplicated by kind alone (the page it names is the browser's word), its emails
   * share one site-wide hourly allowance (RATE_POLICIES.clientSecurityAlerts; past it the
   * event is still recorded), and it never carries a ban link.
   */
  source?: "server" | "client";
  /**
   * A site-wide allowance this kind of server event's emails share (a warning that a
   * long run can raise again and again, such as the site-wide wrong-password alarm):
   * each email takes one from the bucket `key` under RATE_POLICIES[policy]; past it the
   * event is still recorded, not mailed. An email that could not be sent gives its one
   * back, so a warning can be raised again until it has really gone out.
   */
  emailAllowance?: { key: string; policy: RatePolicyName };
};

let recentDedup = new Map<string, number>();
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

function dedupKey(ev: SecurityEventInput, classification: string): string {
  // Dedup by classification + kind + ip + route over a 5-minute window
  // so a single misbehaving client doesn't flood the admin mailbox
  // during sustained probing. Suspicious and Breach events for the
  // same kind get separate dedup keys so a Suspicious -> Breach
  // escalation still gets through. A browser's report names its own
  // route, so a new route on every report would pass the window: those
  // are deduplicated by kind alone.
  if (ev.source === "client") return `${classification}|client|${ev.kind}`;
  return `${classification}|${ev.kind}|${ev.ipAddress ?? ""}|${ev.route ?? ""}`;
}

function shouldDedup(ev: SecurityEventInput, classification: string): boolean {
  const key = dedupKey(ev, classification);
  const last = recentDedup.get(key);
  const now = Date.now();
  if (last && now - last < DEDUP_WINDOW_MS) return true;
  recentDedup.set(key, now);
  // Periodically rotate the dedup map so it can't grow unbounded.
  if (recentDedup.size > 1000) {
    const cutoff = now - DEDUP_WINDOW_MS;
    const next = new Map<string, number>();
    for (const [k, t] of recentDedup.entries()) {
      if (t >= cutoff) next.set(k, t);
    }
    recentDedup = next;
  }
  return false;
}

/** For tests — wipe the in-memory dedup window. */
export function _resetSecurityEventDedupForTests(): void {
  recentDedup = new Map();
}

/** Whose allowance an event's email takes from, when it has one. */
function emailAllowanceOf(ev: SecurityEventInput): SecurityEventInput["emailAllowance"] {
  return ev.source === "client"
    ? { key: "security-alerts:client", policy: "clientSecurityAlerts" }
    : ev.emailAllowance;
}

/**
 * Whether an event may email the administrator. Server-seen events may, unless they
 * name an allowance of their own (emailAllowance), which each email takes one from; a
 * browser's report takes one from the site-wide hourly allowance, so however many
 * arrive, only a few reach the inbox. An allowance that cannot be read sends nothing.
 */
async function mayEmail(ev: SecurityEventInput): Promise<boolean> {
  const allowance = emailAllowanceOf(ev);
  if (!allowance) return true;
  try {
    const { rateLimit, RATE_POLICIES } = await import("./rate-limit");
    const taken = await rateLimit(allowance.key, RATE_POLICIES[allowance.policy]);
    if (taken.ok) return true;
  } catch {
    // Fall through: recorded, not mailed.
  }
  logger.warn(
    ev.source === "client" ? "security.client_alert_withheld" : "security.alert_withheld",
    { kind: ev.kind },
  );
  return false;
}

/**
 * No email went out (the email service refused it or could not be reached, or this server has
 * no email service set up): what the email took from its allowance goes back (mayEmail), or a
 * warning allowed once a day would be lost for the day with nobody told.
 */
async function emailNotSent(ev: SecurityEventInput): Promise<void> {
  const allowance = emailAllowanceOf(ev);
  if (!allowance) return;
  const { releaseRateLimit } = await import("./rate-limit");
  await releaseRateLimit(allowance.key);
}

/**
 * Report a Suspicious Activity event. Use this for *warning signs* —
 * never for confirmed attacks. The admin gets an email that
 * explicitly says no device has been banned and that this is a
 * warning, not a breach.
 */
export async function reportSuspiciousActivity(ev: SecurityEventInput): Promise<void> {
  logger.warn("security.suspicious_activity", {
    kind: ev.kind,
    summary: ev.summary,
    route: ev.route,
    ipAddress: ev.ipAddress,
    userAgent: ev.userAgent,
    detail: ev.detail,
  });
  if (shouldDedup(ev, "Suspicious")) return;
  try {
    const [
      { recordSecurityEvent, updateSecurityEventFlags },
      { recordError },
      { sendSuspiciousActivityAlert },
    ] = await Promise.all([
      import("./security-event-store"),
      import("../data/error-log"),
      import("../email"),
    ]);
    const row = await recordSecurityEvent({
      eventType: ev.kind,
      classification: "Suspicious",
      severity: "warning",
      ipAddress: ev.ipAddress ?? null,
      userAgent: ev.userAgent ?? null,
      deviceCredential: ev.deviceCredential ?? null,
      city: ev.city ?? null,
      region: ev.region ?? null,
      country: ev.country ?? null,
      targetRoute: ev.route ?? null,
      httpMethod: ev.httpMethod ?? null,
      attemptedAction: ev.attemptedAction ?? null,
      accountId: ev.accountId ?? null,
      adminAccount: ev.adminAccount ?? false,
      requestId: ev.requestId ?? null,
    });
    await recordError({
      source: "security",
      kind: ev.kind,
      message: ev.summary,
      route: ev.route,
      severity: "warn",
      context: {
        classification: "Suspicious",
        ipAddress: ev.ipAddress,
        userAgent: ev.userAgent,
        ...ev.detail,
      },
    }).catch(() => undefined);
    if (!(await mayEmail(ev))) return;
    const sendResult = await sendSuspiciousActivityAlert({
      kind: ev.kind,
      summary: ev.summary,
      ipAddress: ev.ipAddress,
      userAgent: ev.userAgent,
      route: ev.route,
      city: ev.city,
      region: ev.region,
      country: ev.country,
      attemptedAccountOrRoute: ev.attemptedAccountOrRoute,
      recommendedAction: ev.recommendedAction,
      detail: ev.detail,
    }).catch(() => null);
    if (sendResult?.ok && sendResult.delivery === "sent") {
      await updateSecurityEventFlags(row.id, { emailSent: true }).catch(() => undefined);
    } else {
      await emailNotSent(ev);
    }
  } catch {
    // Best-effort — never throw from the security sink.
  }
}

/**
 * Report a Security Breach event. Use this for *active or attempted
 * attacks* — script injection, brute force, attempts to bypass the
 * content factory, unauthorized admin mutations. The admin email
 * includes a single-use, signed ban link when a device credential
 * is available.
 */
export async function reportSecurityBreach(ev: SecurityEventInput): Promise<void> {
  logger.warn("security.breach", {
    kind: ev.kind,
    summary: ev.summary,
    route: ev.route,
    ipAddress: ev.ipAddress,
    userAgent: ev.userAgent,
    detail: ev.detail,
  });
  if (shouldDedup(ev, "Breach")) return;
  try {
    const [
      { recordSecurityEvent, updateSecurityEventFlags },
      { recordError },
      { sendSecurityBreachAlert },
      banTokenModule,
    ] = await Promise.all([
      import("./security-event-store"),
      import("../data/error-log"),
      import("../email"),
      import("./ban-token"),
    ]);
    const row = await recordSecurityEvent({
      eventType: ev.kind,
      classification: "Breach",
      severity: "error",
      ipAddress: ev.ipAddress ?? null,
      userAgent: ev.userAgent ?? null,
      deviceCredential: ev.deviceCredential ?? null,
      city: ev.city ?? null,
      region: ev.region ?? null,
      country: ev.country ?? null,
      targetRoute: ev.route ?? null,
      httpMethod: ev.httpMethod ?? null,
      attemptedAction: ev.attemptedAction ?? null,
      accountId: ev.accountId ?? null,
      adminAccount: ev.adminAccount ?? false,
      requestId: ev.requestId ?? null,
    });
    await recordError({
      source: "security",
      kind: ev.kind,
      message: ev.summary,
      route: ev.route,
      severity: "error",
      context: {
        classification: "Breach",
        ipAddress: ev.ipAddress,
        userAgent: ev.userAgent,
        ...ev.detail,
      },
    }).catch(() => undefined);
    // Mint a signed ban link only when we have a device credential, and never for a
    // browser's own report (it cannot be confirmed, and could name the admin's device).
    let banDeviceUrl: string | undefined;
    if (ev.deviceCredential && ev.source !== "client") {
      try {
        banDeviceUrl = banTokenModule.buildSignedBanUrl({
          securityEventId: row.id,
          deviceCredential: ev.deviceCredential,
        });
        await updateSecurityEventFlags(row.id, { banTokenIssued: true }).catch(() => undefined);
      } catch {
        // Fall through with no ban link.
      }
    }
    if (!(await mayEmail(ev))) return;
    const sendResult = await sendSecurityBreachAlert({
      kind: ev.kind,
      summary: ev.summary,
      ipAddress: ev.ipAddress,
      userAgent: ev.userAgent,
      route: ev.route,
      banDeviceUrl,
      detail: ev.detail,
    }).catch(() => null);
    if (sendResult?.ok && sendResult.delivery === "sent") {
      await updateSecurityEventFlags(row.id, { emailSent: true }).catch(() => undefined);
    } else {
      await emailNotSent(ev);
    }
  } catch {
    // Best-effort — never throw from the security sink.
  }
}

/**
 * Backwards-compatible alias for callers that still use the generic
 * `reportSecurityEvent` name. Defaults to Breach (matches the
 * previous behavior, which only had one tier). New callers should
 * pick `reportSuspiciousActivity` or `reportSecurityBreach`
 * explicitly.
 */
export async function reportSecurityEvent(ev: SecurityEventInput): Promise<void> {
  return reportSecurityBreach(ev);
}
