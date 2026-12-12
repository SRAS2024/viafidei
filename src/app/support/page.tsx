import type { Metadata } from "next";
import { AccountPage } from "@/components/profile/AccountPage";
import { getTranslator } from "@/lib/i18n/server";
import { SUPPORT_FIELDS, type SupportField, type SupportOutcome } from "@/lib/support/fields";
import { issueSupportFormToken } from "@/lib/support/form-guard";
import { memberFromSession } from "@/lib/support/member";
import { SupportForm, type SupportInitial } from "./SupportForm";

// Each copy of the form carries its own signed note, and a member's own details.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("support.title"),
    description: t("support.metaDescription"),
    alternates: { canonical: "/support" },
  };
}

const ERROR_OUTCOMES: ReadonlySet<string> = new Set<SupportOutcome>([
  "invalid",
  "retry",
  "rate",
  "busy",
  "server",
]);

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * The outcome a post without script was sent back with. Only known values are read, so
 * nothing from the address bar reaches the page as it is.
 */
function initialFrom(query: Record<string, string | string[] | undefined>): SupportInitial {
  if (first(query.sent) === "1") {
    const n = first(query.n);
    return { kind: "sent", number: n && /^[A-Za-z0-9-]{1,32}$/.test(n) ? n : null };
  }
  const error = first(query.error);
  if (error && ERROR_OUTCOMES.has(error)) {
    const field = first(query.field);
    return {
      kind: "error",
      outcome: error as SupportOutcome,
      field: SUPPORT_FIELDS.find((name) => name === field) as SupportField | undefined,
    };
  }
  return null;
}

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t, locale } = await getTranslator();
  const member = await memberFromSession();
  const initial = initialFrom(await searchParams);

  return (
    <AccountPage title={t("support.title")} subtitle={t("support.lede")}>
      <SupportForm
        formToken={issueSupportFormToken()}
        member={member ? { name: member.name, email: member.email } : null}
        initial={initial}
        labels={{
          name: t("support.name"),
          email: t("support.email"),
          subject: t("support.subject"),
          message: t("support.message"),
          fromAccount: t("support.fromAccount"),
          submit: t("support.submit"),
          sending: t("support.sending"),
          sentTitle: t("support.sent.title"),
          sentNumber: t("support.sent.number"),
          sentBody: t("support.sent.body"),
          queuedBody: t("support.queued.body"),
          another: t("support.another"),
          errors: {
            name: t("support.error.name"),
            email: t("support.error.email"),
            subject: t("support.error.subject"),
            message: t("support.error.message"),
            retry: t("support.error.retry", { button: t("support.submit") }),
            rate: t("support.error.rate"),
            busy: t("support.error.busy"),
            server: t("support.error.server"),
            offline: t("support.error.offline"),
            tooLong: t("profile.change.tooLong"),
          },
          locale,
          needsScript: t("support.needsScript"),
          emailInstead: t("support.emailInstead"),
          privacyBefore: t("support.privacy.before"),
          privacyLink: t("support.privacy.link"),
          privacyAfter: t("support.privacy.after"),
          leaveEmpty: t("auth.leaveEmpty"),
        }}
      />
    </AccountPage>
  );
}
