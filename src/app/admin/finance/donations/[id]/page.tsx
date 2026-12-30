import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Eastern } from "@/components/admin/finance/Eastern";
import { Money } from "@/components/admin/finance/Money";
import { Pill } from "@/components/admin/finance/Pill";
import { RefundSection } from "@/components/admin/finance/RefundSection";
import { PageMessage } from "@/components/admin/PageMessage";
import { adminNames } from "@/lib/admin/directory";
import { requireAdminPage } from "@/lib/admin/guard";
import { can } from "@/lib/admin/permissions";
import { findGift, type Gift } from "@/lib/finance/donations";
import { usd } from "@/lib/finance/money";
import { isWaiting } from "@/lib/finance/refund";
import {
  type ChargeFacts,
  type Dispute,
  LIVE_PROBLEM,
  type LiveProblem,
  readCharge,
  readDisputes,
  stripePage,
} from "@/lib/finance/stripe-live";
import { disputeTaken, giftNet } from "@/lib/finance/totals";
import {
  disputeReason,
  disputeStatus,
  donationStatus,
  humanize,
  isOpenDispute,
  methodWords,
  needsAnswer,
  outcomeOf,
  refundFields,
  refundReason,
  refundStatus,
  TIMES_ARE,
} from "@/lib/finance/words";
import { readStripeConfig } from "@/lib/give/stripe";

export const metadata: Metadata = { title: "Donation" };
export const dynamic = "force-dynamic";

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Each thing that happened to it, in order. What has no known time comes where it belongs. */
function timeline(
  gift: Gift,
  dispute: Dispute | null,
  names: ReadonlyMap<string, string>,
): { key: string; at: Date | null; text: string }[] {
  const steps = [{ key: "started", at: gift.createdAt as Date | null, text: "Started" }];
  if (gift.succeededAt) steps.push({ key: "received", at: gift.succeededAt, text: "Received" });
  else if (gift.status !== "created") {
    steps.push({ key: "status", at: null, text: donationStatus(gift.status).label });
  }
  const later = gift.refunds.map((refund) => ({
    key: refund.id,
    at: refund.createdAt as Date | null,
    text: [
      `Refund of ${usd(refund.amountCents)}: ${refundStatus(refund).label}`,
      `Reason: ${refundReason(refund.reason)}`,
      refund.source === "stripe"
        ? "Made in Stripe"
        : `Asked for by ${names.get(refund.requestedBy ?? "") ?? "an admin"}`,
    ].join(". "),
  }));
  if (gift.disputed) {
    later.push({
      key: "dispute",
      at: dispute?.openedAt ?? null,
      text: `Disputed by the cardholder${dispute ? `. ${disputeReason(dispute.reason)}` : ""}`,
    });
  }
  // One whose day Stripe has not said comes last.
  const time = (at: Date | null) => at?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return [...steps, ...later.sort((a, b) => time(a.at) - time(b.at))];
}

/** Everything known about one donation, and its refund. */
export default async function DonationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdminPage("finance.read");
  const { id } = await params;
  const query = await searchParams;
  const gift = await findGift(id);
  if (!gift) notFound();

  const now = new Date();
  const intent = gift.stripePaymentIntentId;
  const [charge, disputes, names] = await Promise.all([
    gift.stripeChargeId ? readCharge(gift.stripeChargeId) : null,
    gift.disputed && intent ? readDisputes({ paymentIntentId: intent }) : null,
    adminNames(gift.refunds.flatMap((refund) => refund.requestedBy ?? [])),
  ]);
  const facts: ChargeFacts | null = charge?.ok ? charge.value : null;
  const dispute = disputes?.ok ? (disputes.value.disputes[0] ?? null) : null;
  const problem: LiveProblem | null =
    charge && !charge.ok ? charge.problem : disputes && !disputes.ok ? disputes.problem : null;

  const said = outcomeOf(query);
  // Opened again after the ten-minute check had Stripe's answer: it is no longer unknown.
  const outcome = said?.code === "unknown" && !gift.refunds.some(isWaiting) ? null : said;
  const canRefund = can(admin.role, "finance.refund");
  const status = donationStatus(gift.status);
  const received = gift.status === "succeeded";
  const unread = charge && !charge.ok ? "Not known: Stripe did not say" : "Not known";
  const disputeNow = gift.disputed
    ? disputeStatus(dispute?.status ?? gift.disputeStatus ?? "")
    : null;
  const held = disputeTaken(gift);

  return (
    <div className="admin__page">
      <p className="admin__crumb">
        <Link href="/admin/finance/donations">Donations</Link>
      </p>
      <div className="admin__page-head">
        <h1 className="admin__title">Donation of {usd(gift.giftCents)}</h1>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      {outcome && !(outcome.step && canRefund) ? (
        <PageMessage tone={outcome.tone}>{outcome.text}</PageMessage>
      ) : null}
      {problem ? (
        <p className="admin__notice">
          {LIVE_PROBLEM[problem]} What only Stripe knows is missing below.
        </p>
      ) : null}

      <section className="admin__section" aria-labelledby="donation-donor">
        <h2 id="donation-donor">Donor</h2>
        <dl className="admin__facts finance__facts">
          <Fact name="Name">{facts?.name ?? unread}</Fact>
          <Fact name="Email address">{facts?.email ?? unread}</Fact>
          <Fact name="Paid with">{methodWords(gift, facts?.last4)}</Fact>
          <Fact name="Date">
            <Eastern at={gift.succeededAt ?? gift.createdAt} now={now} /> Eastern
          </Fact>
        </dl>
      </section>

      <section className="admin__section" aria-labelledby="donation-amounts">
        <h2 id="donation-amounts">Amounts</h2>
        <dl className="admin__facts admin__facts--money">
          <Fact name="Given">
            <Money cents={gift.giftCents} />
          </Fact>
          <Fact name="Card fee covered">
            {gift.coverFee ? <Money cents={gift.feeCents} /> : "No"}
          </Fact>
          <Fact name="Charged">
            {received ? <Money cents={gift.totalCents} /> : "Nothing was charged"}
          </Fact>
          {received ? (
            <>
              <Fact name="Stripe fee">
                <Money cents={gift.stripeFeeCents} />
              </Fact>
              <Fact name="Refunded">
                <Money cents={gift.refundedCents} />
              </Fact>
              {held > 0 ? (
                <Fact
                  name={
                    isOpenDispute(gift.disputeStatus) ? "Held in a dispute" : "Lost in a dispute"
                  }
                >
                  <Money cents={held} />
                </Fact>
              ) : null}
              <Fact name="Net">
                <Money cents={giftNet(gift)} />
              </Fact>
            </>
          ) : null}
        </dl>
      </section>

      {disputeNow ? (
        <section className="admin__section" aria-labelledby="donation-dispute">
          <h2 id="donation-dispute">Card dispute</h2>
          <dl className="admin__facts">
            <Fact name="Status">
              <Pill tone={disputeNow.tone}>{disputeNow.label}</Pill>
              {disputeNow.note ? <p>{disputeNow.note}</p> : null}
            </Fact>
            <Fact name="Why">{dispute ? disputeReason(dispute.reason) : "Not known"}</Fact>
            <Fact name="Amount">
              <Money cents={dispute?.amountCents ?? gift.disputedCents} />
            </Fact>
            {needsAnswer(dispute?.status ?? gift.disputeStatus) ? (
              <Fact name="Answer by">
                {dispute?.answerBy ? (
                  <>
                    <Eastern at={dispute.answerBy} now={now} /> Eastern
                  </>
                ) : (
                  "Not known"
                )}
              </Fact>
            ) : null}
          </dl>
          {intent && needsAnswer(dispute?.status ?? gift.disputeStatus) ? (
            <p className="admin__actions">
              <a href={stripePage(`payments/${intent}`)} className="btn">
                Answer in Stripe
              </a>
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="admin__section" aria-labelledby="donation-timeline">
        <h2 id="donation-timeline">What happened</h2>
        <ol className="admin__list" role="list">
          {timeline(gift, dispute, names).map(({ key, at, text }) => (
            <li key={key}>
              {at ? (
                <>
                  <Eastern at={at} now={now} />
                  {": "}
                </>
              ) : null}
              {text}.
            </li>
          ))}
        </ol>
        <p className="small admin__fineprint">{TIMES_ARE}</p>
      </section>

      <section className="admin__section" aria-labelledby="donation-risk">
        <h2 id="donation-risk">Risk</h2>
        <p>
          {gift.riskFlag
            ? "Flagged as risky: its card, or where it came from, had failed tries the same day, which can be card testing. If it is, refund it as fraud."
            : "Not flagged as risky by the site."}{" "}
          {facts?.riskLevel
            ? `Stripe’s own risk level: ${humanize(facts.riskLevel).toLowerCase()}.`
            : ""}
        </p>
      </section>

      <section className="admin__section" aria-labelledby="donation-receipt">
        <h2 id="donation-receipt">Receipt</h2>
        {!received ? (
          <p>There is no receipt for a donation that was not completed.</p>
        ) : (
          <>
            <p>
              {gift.receiptRequested
                ? `The donor asked for one by email${facts?.receiptEmail ? `, at ${facts.receiptEmail}` : ""}. Stripe sends it.`
                : "The donor did not ask for one by email."}
              {facts?.receiptNumber ? ` Its number is ${facts.receiptNumber}.` : ""}
            </p>
            {facts?.receiptUrl ? (
              <p className="admin__actions">
                <a href={facts.receiptUrl} className="btn btn--quiet">
                  Open the receipt at Stripe
                </a>
              </p>
            ) : null}
          </>
        )}
      </section>

      <section className="admin__section" aria-labelledby="donation-stripe">
        <h2 id="donation-stripe">In Stripe</h2>
        {intent ? (
          <>
            <dl className="admin__facts finance__facts">
              <Fact name="Payment">
                <span className="admin__code">{intent}</span>
              </Fact>
              {gift.stripeChargeId ? (
                <Fact name="Charge">
                  <span className="admin__code">{gift.stripeChargeId}</span>
                </Fact>
              ) : null}
              {gift.refunds.map((refund) =>
                refund.stripeRefundId ? (
                  <Fact key={refund.id} name={`Refund of ${usd(refund.amountCents)}`}>
                    <span className="admin__code">{refund.stripeRefundId}</span>
                  </Fact>
                ) : null,
              )}
            </dl>
            <p className="admin__actions">
              <a href={stripePage(`payments/${intent}`)} className="btn btn--quiet">
                Open this payment in Stripe
              </a>
            </p>
          </>
        ) : (
          <p>This donation never reached Stripe.</p>
        )}
      </section>

      {canRefund ? (
        <RefundSection
          gift={gift}
          connected={readStripeConfig() !== null}
          outcome={outcome}
          typed={refundFields(query)}
          now={now}
        />
      ) : null}
    </div>
  );
}
