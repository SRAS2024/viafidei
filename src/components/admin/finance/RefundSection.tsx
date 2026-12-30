import type { DonationRefund } from "@prisma/client";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageMessage } from "@/components/admin/PageMessage";
import type { Gift } from "@/lib/finance/donations";
import { usd } from "@/lib/finance/money";
import { isWaiting, refundable } from "@/lib/finance/refund";
import type { Outcome, RefundFields } from "@/lib/finance/words";
import { REFUND_CODE_MINUTES } from "@/lib/finance/refund-code";
import { Eastern } from "./Eastern";

const REASONS = [
  { value: "duplicate", label: "A mistake: the donation was made twice" },
  {
    value: "requested_by_customer",
    label: "Another mistake the donor asked us to correct (such as a wrong amount)",
  },
  { value: "fraudulent", label: "Fraud (a stolen card or card testing)" },
] as const;

const MESSAGE = "refund-message";

function Waiting({ refund, now }: { refund: DonationRefund; now: Date }) {
  return (
    <>
      <h2 id="refund">A refund is waiting for Stripe’s answer</h2>
      <p>
        A refund of {usd(refund.amountCents)}, asked for <Eastern at={refund.createdAt} now={now} />
        , has no final answer yet. It may already have gone through. Checking looks for it at
        Stripe, and sends that same refund again only if Stripe does not have it, so it can never be
        made twice.
      </p>
      <form method="post" action={`/api/admin/finance/donations/${refund.donationId}/refund`}>
        <input type="hidden" name="intent" value="check" />
        <button type="submit" className="btn">
          Check the refund again
        </button>
      </form>
    </>
  );
}

function Refused({ children }: { children: ReactNode }) {
  return (
    <>
      <h2 id="refund">Refund</h2>
      <p>{children}</p>
    </>
  );
}

/**
 * Refunding one donation, in two steps that are both plain forms: a code emailed to the admin,
 * then the reason, the amount and the code. A message about either is beside them, and the
 * focus lands on it as the page loads, one step before the field it is about.
 */
export function RefundSection({
  gift,
  connected,
  requestKey,
  outcome,
  typed,
  now,
}: {
  gift: Gift;
  connected: boolean;
  /** Made with the page, so the button pressed twice is one refund. */
  requestKey: string;
  outcome: { code: string; said: Outcome } | null;
  /** What was typed before the page came back with something to correct. */
  typed: RefundFields;
  now: Date;
}) {
  const waiting = gift.refunds.find(isWaiting);
  const remaining = refundable(gift);
  const beside = outcome?.said.beside ? outcome : null;
  const wrong = (code: string) =>
    beside?.code === code ? { "aria-invalid": true, "aria-describedby": MESSAGE } : {};

  let body: ReactNode;
  if (waiting) body = <Waiting refund={waiting} now={now} />;
  else if (gift.status !== "succeeded") {
    body = <Refused>This donation was not completed, so there is nothing to refund.</Refused>;
  } else if (gift.disputed) {
    body = (
      <Refused>
        A disputed donation cannot be refunded.{" "}
        <Link href="/admin/finance/disputes?show=all">Card disputes</Link> has what to do instead.
      </Refused>
    );
  } else if (remaining === 0) body = <Refused>All of it has been refunded.</Refused>;
  else if (!connected) {
    body = <Refused>Stripe is not connected, so nothing can be refunded.</Refused>;
  } else {
    const action = `/api/admin/finance/donations/${gift.id}`;
    body = (
      <>
        <h2 id="refund">Refund</h2>
        <p>
          For mistakes and fraud only. {usd(remaining)} can still be refunded. Stripe keeps its fee.
        </p>

        <h3>Step 1: get a code</h3>
        <p>
          A refund needs a fresh 6-digit code, emailed to you now, even though you are signed in. It
          works for {REFUND_CODE_MINUTES} minutes.
        </p>
        <form method="post" action={`${action}/code`}>
          <button type="submit" className="btn btn--quiet">
            Email me a code
          </button>
        </form>

        <h3>Step 2: confirm the refund</h3>
        {beside ? (
          <div id={MESSAGE}>
            <PageMessage tone={beside.said.tone}>{beside.said.text}</PageMessage>
          </div>
        ) : null}
        <form method="post" action={`${action}/refund`} className="admin__form">
          <input type="hidden" name="key" value={requestKey} />
          <fieldset {...wrong("reason")}>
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
          <fieldset>
            <legend>How much?</legend>
            <label className="admin__check">
              <input type="radio" name="amount" value="full" defaultChecked={!typed.part} />
              <span>Everything that can still be refunded, {usd(remaining)}</span>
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
      </>
    );
  }
  return (
    <section className="admin__section" aria-labelledby="refund">
      {body}
    </section>
  );
}
