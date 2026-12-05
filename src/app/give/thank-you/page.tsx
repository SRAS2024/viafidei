import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/profile/AccountPage";
import { intlLocaleFor } from "@/lib/email/layout";
import { formatUsd } from "@/lib/give/fee";
import { refreshGift } from "@/lib/give/intent";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { FocusOnArrival } from "./FocusOnArrival";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("give.thanks.title"), robots: { index: false, follow: false } };
}

const GIFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Where a gift lands once it is given. The server asks Stripe how the gift stands (its own
 * PaymentIntent only), so the page never takes the browser's word for it: succeeded says
 * thank you with the amount, processing says it is on its way, anything else says it
 * could not be confirmed. The heading takes the focus, so VoiceOver starts with it.
 */
export default async function GiveThankYouPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getTranslator();
  const locale = await getLocale();
  const raw = (await searchParams).gift;
  const id = Array.isArray(raw) ? raw[0] : raw;
  const gift = id && GIFT_ID.test(id) ? await refreshGift(id) : null;
  const amount = gift ? formatUsd(gift.totalCents, intlLocaleFor(locale)) : "";

  let title = t("give.title");
  let body = t("give.thanks.unknown");
  let receipt: string | null = null;
  if (gift?.status === "succeeded") {
    title = t("give.thanks.title");
    body = t("give.thanks.body", { amount });
    receipt = t("give.thanks.receipt");
  } else if (gift?.status === "processing") {
    title = t("give.thanks.title");
    body = t("give.thanks.processing", { amount });
  }

  return (
    <AccountPage title={title}>
      <FocusOnArrival />
      <div className="vf-support-done">
        <p className="vf-give-thanks">{body}</p>
        {receipt ? <p className="vf-form-note">{receipt}</p> : null}
        {gift?.status === "succeeded" || gift?.status === "processing" ? (
          <p className="vf-fineprint">{t("give.notDeductible")}</p>
        ) : null}
        {/* Loaded afresh, for a new form with its own security policy (@/lib/give/paths). */}
        <a href="/give" className="vf-link-action" data-full-load="">
          {t("give.thanks.again")}
        </a>
        <Link href="/" className="vf-link-action">
          {t("give.thanks.home")}
        </Link>
      </div>
    </AccountPage>
  );
}
