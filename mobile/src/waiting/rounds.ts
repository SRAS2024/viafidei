import { ApiError } from "@/api/errors";
import { useAccount } from "@/store/account";
import type { Sent, Why } from "./model";

/**
 * Why one thing could not be sent. "offline": no answer came. "signed_out": the member who wrote
 * it has gone meanwhile, and there is nobody to tell.
 */
export type Refusal = {
  why: Why | "offline" | "signed_out";
  /** The answer's status (0 without one), where there was a call. */
  status?: number;
  /** The seconds the server asked to wait (429). */
  wait?: number;
};

/** One thing that waits, as a round meets it. */
export type Turn = {
  /** Tells it apart from the others in the round. */
  key: string;
  /** Sends it: null once the account has it, or has been told that it is gone. */
  send: () => Promise<Refusal | null>;
};

/** What a call that did not work leaves of itself. */
export function refusal(e: unknown, why: Refusal["why"]): Refusal {
  return e instanceof ApiError ? { why, status: e.status, wait: e.retryAfter } : { why };
}

/** When the server takes changes again, should it not say (429). */
const MINUTE_MS = 60_000;
/**
 * The pauses before what found no answer, or a fault of the server, goes again while the app stays
 * open. (It also goes at once when the internet is back, at launch and on each return to the app:
 * src/sync/account.ts.)
 */
const PAUSES_MS = [30_000, 60_000, 120_000, 300_000];

/** Whether the account is known to take nothing before the Terms & Conditions are accepted. */
const held = (): boolean => useAccount.getState().agreementRequired;
/** It is known now. The app asks for them by itself (AccountGate in app/_layout.tsx). */
const hold = (): void => useAccount.getState().setAgreementRequired(true);

/** The reasons that pass by themselves. */
const PASSES: readonly Refusal["why"][] = ["offline", "rate_limited", "server", "unavailable"];

export type Rounds = {
  /**
   * Sends everything that waits, one thing after the other, each once; asked for again meanwhile,
   * the round on its way is the answer. It takes what has come since, too, and begins once more
   * when it found no internet: that may have come back just then.
   */
  now: () => Promise<Sent>;
  /**
   * The member has just asked for this one, so it goes before the others, and its page tells them
   * how it went: null once it is there. When it went, so can whatever else waits.
   */
  one: (send: Turn["send"]) => Promise<Refusal | null>;
  /** Nothing goes by itself any more: what waited has left this phone with its member. */
  stop: () => void;
};

/**
 * How one kind of thing is sent: `next` gives the next one that can go now and is not among those
 * this round has seen, or null; `rest` says how it stands with what cannot (see Sent). A round
 * stops politely: where there is no answer, where the server takes nothing more for now, and
 * where it waits for the member. A thing refused for a reason of its own keeps that reason and
 * does not stop the ones after it.
 */
export function roundsOf({
  next,
  rest,
}: {
  next: (seen: ReadonlySet<string>) => Turn | null;
  rest: () => Sent;
}): Rounds {
  let going: Promise<Sent> | null = null;
  /**
   * It was asked for while one was on its way. A round that ends without an answer, or because
   * its member left, may be what another member's round waited for: that one goes next.
   */
  let again = false;
  let later: ReturnType<typeof setTimeout> | undefined;
  let misses = 0;

  /** It goes again by itself, also if the app is just left open. */
  const goOn = (refused: Refusal) => {
    clearTimeout(later);
    const pause =
      refused.why === "rate_limited"
        ? (refused.wait ?? 0) * 1000 || MINUTE_MS
        : PAUSES_MS[Math.min(misses++, PAUSES_MS.length - 1)]!;
    later = setTimeout(() => void now(), pause);
  };

  const round = async (): Promise<Sent> => {
    clearTimeout(later);
    if (held() && next(new Set())) return "held";
    const seen = new Set<string>();
    let fault: Refusal | null = null;
    let inARow = 0;
    for (let turn = next(seen); turn; turn = next(seen)) {
      seen.add(turn.key);
      const refused = await turn.send();
      if (!refused) {
        inARow = misses = 0;
        continue;
      }
      if (refused.status === 401) return "held";
      switch (refused.why) {
        case "signed_out":
          return "held";
        case "agreement":
          hold();
          return "held";
        case "offline":
          goOn(refused);
          return "offline";
        case "rate_limited":
          goOn(refused);
          return "later";
        case "server":
        case "unavailable":
          // One that the server cannot take does not stop the rest; two in a row are no accident.
          fault = refused;
          if ((inARow += 1) < 2) continue;
          break;
        default:
          inARow = 0;
          continue;
      }
      break;
    }
    if (fault) goOn(fault);
    return fault ? "later" : rest();
  };

  const now = (): Promise<Sent> => {
    if (going) again = true;
    going ??= (async () => {
      try {
        let ended: Sent;
        do {
          again = false;
          ended = await round();
        } while (again && (ended === "offline" || ended === "held"));
        return ended;
      } finally {
        going = null;
      }
    })();
    return going;
  };

  return {
    now,
    one: async (send) => {
      const refused = await send();
      if (!refused) {
        misses = 0;
        if (next(new Set())) void now();
      } else if (refused.why === "agreement") {
        hold();
      } else if (PASSES.includes(refused.why)) {
        goOn(refused);
      }
      return refused;
    },
    stop: () => {
      clearTimeout(later);
      misses = 0;
    },
  };
}
