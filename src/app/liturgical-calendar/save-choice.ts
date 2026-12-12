import { isLoggedOut } from "@/components/profile/logged-out";

/**
 * Saves a signed-in member's calendar choice (Church and/or country) to their account.
 *
 * A menu fires `change` for every option an arrow key passes (Windows, and screen
 * readers in focus mode), so saves are gathered: the latest values are sent once the
 * menu has been still for a moment, and the result is reported only for the save that
 * was actually sent last. An older request still on its way is cancelled, but its
 * fields travel with the newer one (a PATCH stores only the fields it names, so none is
 * lost). Refused for sending too often (429), the save is sent once more after the time
 * the server asks for (Retry-After, at most a minute) before a failure is reported.
 */
/**
 * Whether the account kept the choice. This browser keeps it in either case, so a member who
 * is logged in here no more has lost nothing, and is told where the choice is.
 */
export type ChoiceOutcome = "saved" | "failed" | "logged_out";

type Patch = { church?: string; calendarCountry?: string | null };

const SETTLE_MS = 700;
const MAX_RETRY_MS = 60_000;

let pending: Patch = {};
let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight: { controller: AbortController; body: Patch } | null = null;
let report: ((outcome: ChoiceOutcome) => void) | undefined;
let retried = false;

function schedule(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    void flush();
  }, ms);
}

/** Seconds of a Retry-After header, or a few when it names none. */
function retryAfterMs(res: Response): number {
  const seconds = Number(res.headers.get("retry-after"));
  return Math.min(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 5000, MAX_RETRY_MS);
}

async function flush() {
  // A cancelled request's fields go with this one, under anything chosen since.
  const body: Patch = { ...(inFlight?.body ?? {}), ...pending };
  pending = {};
  inFlight?.controller.abort();
  const controller = new AbortController();
  const sent = { controller, body };
  inFlight = sent;
  const done = report;
  try {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (inFlight !== sent) return;
    inFlight = null;
    if (res.status === 429 && !retried) {
      retried = true;
      pending = { ...body, ...pending };
      schedule(retryAfterMs(res));
      return;
    }
    retried = false;
    done?.(res.ok ? "saved" : isLoggedOut(res) ? "logged_out" : "failed");
  } catch {
    if (controller.signal.aborted) return;
    if (inFlight === sent) inFlight = null;
    retried = false;
    done?.("failed");
  }
}

/** Queue a save; `onResult` hears what became of the save that carried it. */
export function saveCalendarChoice(
  patch: Patch,
  onResult?: (outcome: ChoiceOutcome) => void,
): void {
  if (typeof fetch === "undefined") return;
  pending = { ...pending, ...patch };
  report = onResult;
  retried = false;
  schedule(SETTLE_MS);
}
