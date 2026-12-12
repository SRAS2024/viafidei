"use client";

import { useRef } from "react";
import { LoggedOut } from "@/components/profile/logged-out";
import { makeClientId } from "@/lib/content-shared/client-id";
import { agreementAcceptPath } from "@/lib/legal/accept-path";
import { isAgreementRequired } from "@/lib/legal/agreement-client";
import type { ChangeLabels } from "./change-labels";
import { noteChange } from "./ReadAgain";

/** Why a change to the member's goals or milestones was not made. */
export type ChangeFailure =
  | "signed_out"
  | "agreement_required"
  | "rate_limited"
  /** What was to be changed has been deleted. */
  | "gone"
  /** It is there, but no longer in a state that allows the change. */
  | "conflict"
  | "server_error"
  /** No answer came back, so the change may have been made all the same. */
  | "no_answer";

/** `refusal` is the body of the answer that said no, where there was one. */
export type ChangeResult<T> =
  | { failure: ChangeFailure; refusal?: unknown; data?: undefined }
  | { failure: null; data: T };

async function failureOf(res: Response): Promise<ChangeFailure> {
  if (await isAgreementRequired(res)) return "agreement_required";
  switch (res.status) {
    case 401:
    // Another member's: someone else has signed in here since the page was opened.
    case 403:
      return "signed_out";
    case 404:
      return "gone";
    case 409:
      return "conflict";
    case 429:
      return "rate_limited";
    default:
      return "server_error";
  }
}

/**
 * Send a change, or with GET ask for what is there now, and say how it went. It never
 * throws, so no failure goes unsaid.
 */
export async function sendChange<T>(
  url: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: object,
): Promise<ChangeResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      ...(body
        ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
        : {}),
    });
    const failure = res.ok ? null : await failureOf(res);
    // Not as the pages show it any more: changed by this, or found changed elsewhere.
    if (method !== "GET" && (!failure || failure === "gone" || failure === "conflict")) {
      noteChange();
    }
    if (failure) return { failure, refusal: await res.json().catch(() => null) };
    return { failure: null, data: (await res.json()) as T };
  } catch {
    return { failure: "no_answer" };
  }
}

/**
 * The id of what a form is about to create. The same words sent again (the answer to the
 * first try may have been lost) carry the same id, so the server finds what it made and
 * makes nothing twice. Other words are something else to create, under an id of their own.
 */
export function useAttemptId() {
  const attempt = useRef<{ id: string; words: string } | null>(null);
  return {
    idFor(words: string): string {
      if (attempt.current?.words !== words) attempt.current = { id: makeClientId(), words };
      return attempt.current.id;
    },
    /** Once it is created, the same words again are a second one, asked for on purpose. */
    done() {
      attempt.current = null;
    },
  };
}

/**
 * A change that was not made, and what to say when its reason is none of the shared ones, or
 * when it was never sent (`failure` null).
 */
export type ChangeProblem = {
  failure: ChangeFailure | null;
  message: string;
  /** It was typed, so there is something that stays in its field, to be sent again. */
  typed?: boolean;
};

/**
 * Why a change was not made. Inserted when it happens, so a screen reader speaks it. What
 * the reader typed stays in front of them, which is why logging in and accepting the
 * Agreement open in a new tab.
 */
export function ChangeAlert({
  problem,
  labels,
  next,
  className = "",
}: {
  problem: ChangeProblem | null;
  labels: ChangeLabels;
  /** The page to come back to after logging in or accepting the Agreement. */
  next: string;
  className?: string;
}) {
  if (!problem) return null;
  const { failure, message, typed } = problem;
  return (
    <p role="alert" className={`vf-notice vf-notice-error ${className}`}>
      {failure === "signed_out" ? (
        <LoggedOut labels={labels} next={next} />
      ) : failure === "agreement_required" ? (
        <>
          {typed ? labels.typedAgreementNeeded : labels.agreementNeeded}{" "}
          <a
            href={agreementAcceptPath(next)}
            target="_blank"
            rel="noopener noreferrer"
            className="vf-link"
          >
            {labels.acceptNewTab}
          </a>
        </>
      ) : failure === "rate_limited" ? (
        labels.rateLimited
      ) : failure === "no_answer" ? (
        labels.noAnswer
      ) : (
        message
      )}
    </p>
  );
}
