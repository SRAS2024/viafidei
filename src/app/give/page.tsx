import type { Metadata } from "next";
import { AccountPage } from "@/components/profile/AccountPage";
import { intlLocaleFor } from "@/lib/email/layout";
import {
  DEFAULT_GIFT_CENTS,
  MAX_GIFT_CENTS,
  MIN_GIFT_CENTS,
  QUICK_GIFTS_CENTS,
} from "@/lib/give/config";
import { formatUsd } from "@/lib/give/fee";
import { issueGiveFormToken } from "@/lib/give/form-guard";
import { readStripeConfig } from "@/lib/give/stripe";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { GiveForm, type GiveLabels } from "./GiveForm";

// Each copy of the form carries its own signed note.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("give.title"),
    description: t("give.metaDescription"),
    alternates: { canonical: "/give" },
  };
}

/** Stripe.js's language for each site language (Latin has none; Tagalog is Filipino). */
function stripeLocaleFor(locale: string): string {
  if (locale === "pt") return "pt-BR";
  if (locale === "tl") return "fil";
  if (locale === "la") return "en";
  return locale;
}

/**
 * The Give page: the owner's message, any amount from US$1 to US$10,000, the card-fee
 * line switched on, Apple Pay / Google Pay and the card form (Stripe), an optional
 * receipt address, and one line naming who receives the gift. Only this page and its
 * thank-you page may load Stripe (src/middleware.ts).
 */
export default async function GivePage() {
  const { t } = await getTranslator();
  const locale = await getLocale();
  const intl = intlLocaleFor(locale);
  const stripe = readStripeConfig();
  const money = (cents: number) => formatUsd(cents, intl);

  const labels: GiveLabels = {
    amountLegend: t("give.amount.legend"),
    other: t("give.amount.other"),
    otherLabel: t("give.amount.otherLabel"),
    hint: t("give.amount.hint", { min: money(MIN_GIFT_CENTS), max: money(MAX_GIFT_CENTS) }),
    feeLabel: t("give.fee.label"),
    feeLabelPending: t("give.fee.labelPending"),
    feeNotice: t("give.fee.notice"),
    feeRemove: t("give.fee.remove"),
    total: t("give.total"),
    emailLabel: t("give.email.label"),
    emailHint: t("give.email.hint"),
    wallets: t("give.wallets.label"),
    cardHeading: t("give.card.heading"),
    submit: t("give.submit"),
    agreementBefore: t("give.agreement.before"),
    agreementLink: t("give.agreement.link"),
    agreementAfter: t("give.agreement.after"),
    processing: t("give.processing"),
    loading: t("give.loading"),
    needsScript: t("give.needsScript"),
    leaveEmpty: t("auth.leaveEmpty"),
    errors: {
      amount: t("give.error.amount", { min: money(MIN_GIFT_CENTS), max: money(MAX_GIFT_CENTS) }),
      email: t("give.error.email"),
      declined: t("give.error.declined"),
      retry: t("give.error.retry"),
      rate: t("give.error.rate"),
      paused: t("give.error.paused"),
      unavailable: t("give.error.unavailable"),
      offline: t("give.error.offline"),
      form: t("give.error.form"),
    },
  };

  return (
    <AccountPage
      title={t("give.heading")}
      subtitle={t("give.message")}
      note={
        <>
          <span className="vf-give-recipient">{t("give.recipient")}</span>{" "}
          <span>{t("give.secure")}</span>
        </>
      }
    >
      <GiveForm
        labels={labels}
        formToken={issueGiveFormToken()}
        publishableKey={stripe?.publishableKey ?? null}
        intlLocale={intl}
        stripeLocale={stripeLocaleFor(locale)}
        quickGifts={[...QUICK_GIFTS_CENTS]}
        defaultGift={DEFAULT_GIFT_CENTS}
      />
    </AccountPage>
  );
}
