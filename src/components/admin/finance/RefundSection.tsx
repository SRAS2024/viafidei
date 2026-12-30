import type { ReactNode } from "react";

import { PageMessage } from "@/components/admin/PageMessage";
import type { Gift } from "@/lib/finance/donations";
import { usd } from "@/lib/finance/money";
import { isWaiting, refundable } from "@/lib/finance/refund";
import { REFUND_CODE_MINUTES } from "@/lib/finance/refund-code";
import type { OutcomeCode, RefundFields, Said } from "@/lib/finance/words";
import { Eastern } from "./Eastern";

const REASONS = [
  { value: "duplicate", label: "A mistake: the donation was made twice" },
  {
    value: "requested_by_customer",
    label: "Another mistake the donor asked us to correct (such as a wrong amount)",
  },
  {
    value: "fraudulent",
    label: "Fraud (a stolen card or card testing). Stripe will also block the card.",
  },
] as const;

const MESSAGE = "refund-message";

/** Why this donation has no refund form, or null when it has one. */
function refusal(gift: Gift, connected: boolean): string | null {
  if (gift.status !== "succeeded") {
    return "This donation was not completed, so there is nothing to refund.";
  }
  if (gift.disputed) {
    return "The cardholder disputed this donation, so it cannot be refunded here: the bank decides who has the money.";
  }
  if (refundable(gift) === 0) return "All of it has been refunded.";
  return connected ? null : "Stripe is not connected, so nothing can be refunded.";
}

/**
 * Refunding one donation, in two steps that are both plain forms: a code emailed to the admin,
 * then the reason, the amount and the code. A message about one of them is said inside that
 * step, where the focus lands on it as the page loads, one move before what to do next.
 */
export function RefundSection({
  gift,
  connected,
  outcome,
  typed,
  now,
}: {
  gift: Gift;
  connected: boolean;
  outcome: Said | null;
  /** What was typed before the page came back with something to correct. */
  typed: RefundFields;
  now: Date;
}) {
  const action = `/api/admin/finance/donations/${gift.id}`;
  const waiting = gift.refunds.find(isWaiting);
  const refused = waiting ? null : refusal(gift, connected);
  const message = (step: 1 | 2): ReactNode =>
    outcome?.step === step ? (
      <div id={MESSAGE}>
        <PageMessage tone={outcome.tone}>{outcome.text}</PageMessage>
      </div>
    ) : null;

  if (waiting || refused) {
    return (
      <section className="admin__section" aria-labelledby="refund">
        {/* The links to a waiting refund lead here, and the focus with them. */}
        <h2 id="refund" tabIndex={-1}>
          {waiting ? "A refund is waiting for Stripe’s answer" : "Refund"}
        </h2>
        {message(1) ?? message(2)}
        {waiting ? (
          <>
            <p>
              A refund of {usd(waiting.amountCents)}, asked for{" "}
              <Eastern at={waiting.createdAt} now={now} />, has no final answer yet. It may already
              have gone through. Checking looks for it at Stripe, and sends that same refund again
              only if Stripe does not have it, so it can never be made twice.
            </p>
            <form method="post" action={`${action}/refund`} className="admin__actions">
              <input type="hidden" name="intent" value="check" />
              <button type="submit" className="btn">
                Check the refund again
              </button>
            </form>
          </>
        ) : (
          <p>{refused}</p>
        )}
      </section>
    );
  }

  const remaining = usd(refundable(gift));
  /** The field a message is about names that message. */
  const about = (code: OutcomeCode) =>
    outcome?.code === code ? { "aria-describedby": MESSAGE } : {};
  const wrong = (code: OutcomeCode) =>
    outcome?.code === code ? { "aria-invalid": true, ...about(code) } : {};

  return (
    <section className="admin__section" aria-labelledby="refund">
      <h2 id="refund">Refund</h2>
      <p>For mistakes and fraud only. {remaining} can still be refunded. Stripe keeps its fee.</p>

      <h3 className="finance__step">Step 1: get a code</h3>
      <p>
        A refund needs a fresh 6-digit code, emailed to you now, even though you are signed in. It
        works once, for {REFUND_CODE_MINUTES} minutes.
      </p>
      {message(1)}
      <form method="post" action={`${action}/code`} className="admin__actions">
        <button type="submit" className="btn btn--quiet">
          Email me a code
        </button>
      </form>

      <h3 className="finance__step">Step 2: confirm the refund</h3>
      {message(2)}
      <form method="post" action={`${action}/refund`} className="admin__form finance__refund">
        <fieldset className="finance__choices" {...about("reason")}>
          <legend>Why is it being refunded?</legend>
          {REASONS.map(({ value, label }) => (
            <label key={value} className="admin__check">
              <input
                type="radio"
                name="reason"
                value={value}
                required
                defaultChecked={typed.reason === value}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="finance__choices">
          <legend>How much?</legend>
          <label className="admin__check">
            <input type="radio" name="amount" value="full" defaultChecked={!typed.part} />
            <span>Everything that can still be refunded, {remaining}</span>
          </label>
          <label className="admin__check">
            <input type="radio" name="amount" value="part" defaultChecked={typed.part} />
            <span>Part of it</span>
          </label>
          <label htmlFor="refund-dollars">Amount for a partial refund, in dollars</label>
          <input
            id="refund-dollars"
            name="dollars"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className="field"
            defaultValue={typed.dollars}
            {...wrong("amount")}
          />
        </fieldset>
        <label htmlFor="refund-code">6-digit code from the email</label>
        <input
          id="refund-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          required
          className="field"
          {...wrong("code")}
        />
        <label className="admin__check">
          <input type="checkbox" name="confirm" value="1" required {...wrong("confirm")} />
          <span>I confirm this donation is refunded because of a mistake or fraud.</span>
        </label>
        <div className="admin__actions">
          <button type="submit" className="btn btn--danger">
            Refund
          </button>
        </div>
      </form>
    </section>
  );
}
