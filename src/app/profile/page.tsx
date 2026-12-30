import { redirect } from "next/navigation";
import { changesToTell, termsNoticeAccount } from "@/lib/legal/changes";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
import {
  getProfileCounts,
  getProfileForUser,
  listBadgesForUser,
  type ProfileCounts,
} from "@/lib/data/profile";
import { AppBadges } from "@/components/apps/AppBadges";
import { loggedOutLabels } from "@/components/profile/logged-out-labels";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { ProfileBadgeStrip } from "@/components/profile/ProfileBadgeStrip";
import { SacramentLine } from "@/components/profile/SacramentLine";
import { UnverifiedEmailNotice } from "@/components/profile/UnverifiedEmailNotice";
import { TermsUpdateNotice } from "@/components/legal/TermsUpdateNotice";
import { prisma } from "@/lib/db/client";
import { logPageError } from "@/lib/observability/page-errors";
import { receivedNameKey, receivedSacraments } from "@/lib/sacraments/received";
import { logoutAction } from "@/app/_actions/auth";

// Reads the auth session (cookies), so it can never be statically prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.title") };
}

/** The page's heading, where focus goes when the notice above it closes. */
const NAME_ID = "profile-name";

const EMPTY_COUNTS: ProfileCounts = {
  journalCount: 0,
  prayersSaved: 0,
  saintsSaved: 0,
  apparitionsSaved: 0,
  devotionsSaved: 0,
  goalsCount: 0,
  completedGoalsCount: 0,
  milestonesCount: 0,
};

type ProfileTab = { href: string; key: string; count?: number };
type ProfileSection = {
  key: string;
  tabs: ProfileTab[];
};

export default async function ProfilePage() {
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({ route: "/profile", entityType: "User", error: err });
  }
  if (!user) redirect("/login?next=/profile");
  const standing = await requireAgreementForPage(user.id, "/profile");
  const { t, locale } = await getTranslator();
  // Versions of the Terms & Conditions published since the one this member agreed to, none
  // of which asks them to agree again: told once, in a notice (Agreement section 23).
  const termsChanges = await changesToTell(standing, locale);

  let counts: ProfileCounts = EMPTY_COUNTS;
  let favoriteJournalCount = 0;
  let favoritesTotal = 0;
  let profile: Awaited<ReturnType<typeof getProfileForUser>> = null;
  let badges: Awaited<ReturnType<typeof listBadgesForUser>> = [];
  try {
    [counts, favoriteJournalCount, favoritesTotal, profile, badges] = await Promise.all([
      getProfileCounts(user.id),
      prisma.journalEntry.count({ where: { userId: user.id, isFavorite: true } }),
      // Every saved kind, parishes and novenas included, to match the page it links to.
      prisma.userSavedContent.count({ where: { userId: user.id } }),
      getProfileForUser(user.id),
      listBadgesForUser(user.id),
    ]);
  } catch (err) {
    logPageError({ route: "/profile", entityType: "Profile", error: err });
  }
  const avatarSrc = profile?.avatarMedia?.url ?? null;
  // The sacraments received, under the name: Holy Orders by its highest order.
  const received = receivedSacraments(badges);

  // Sections group user-specific content into clear categories so the page
  // surfaces what is meaningful — goals and milestones, saved content, journals.
  // Saved content (prayers, saints, Our Lady, devotions, parishes…) is one
  // Saved section with per-type tab filters on /profile/favorites — the
  // old per-type /profile/{prayers,saints,apparitions,devotions} pages never
  // existed, so those dashboard links 404'd.
  const sections: ProfileSection[] = [
    {
      key: "profile.section.goals",
      tabs: [
        {
          // The page this opens lists goals still in hand; completed ones have their own.
          href: "/profile/goals",
          key: "profile.tab.goals",
          count: Math.max(counts.goalsCount - counts.completedGoalsCount, 0),
        },
        {
          href: "/profile/goals/completed",
          key: "profile.tab.completedGoals",
          count: counts.completedGoalsCount,
        },
        {
          href: "/profile/milestones",
          key: "profile.tab.milestones",
          count: counts.milestonesCount,
        },
      ],
    },
    {
      key: "profile.section.favorites",
      tabs: [
        { href: "/profile/favorites", key: "profile.tab.allFavorites", count: favoritesTotal },
      ],
    },
    {
      key: "profile.section.journals",
      tabs: [
        { href: "/profile/journal", key: "profile.tab.journal", count: counts.journalCount },
        {
          href: "/profile/journal?filter=favorites",
          key: "profile.tab.journalFavorites",
          count: favoriteJournalCount,
        },
      ],
    },
  ];

  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`;

  return (
    <div>
      {!user.emailVerifiedAt ? (
        <div className="vf-column mb-[var(--space-related)]">
          <UnverifiedEmailNotice
            codeHref={`/verify-email?next=${encodeURIComponent("/profile")}`}
            labels={{
              notice: t("auth.verify.unverifiedNotice"),
              enterCode: t("auth.verify.code.enterCode"),
              resend: t("auth.verify.resend"),
              sent: t("auth.verify.resendSent"),
              rateLimited: t("auth.verify.resendRateLimited"),
              deliveryFailed: t("auth.verify.resendDeliveryFailed"),
              error: t("auth.verify.resendError"),
              ...loggedOutLabels(t),
            }}
          />
        </div>
      ) : null}
      {termsChanges.length > 0 ? (
        <TermsUpdateNotice
          account={termsNoticeAccount(user.id)}
          changes={termsChanges}
          locale={locale}
          focusId={NAME_ID}
          labels={{
            title: t("terms.updatedTitle"),
            read: t("terms.notice.read"),
            ok: t("terms.notice.ok"),
          }}
        />
      ) : null}
      <section className="vf-profile-hero">
        <ProfileAvatar
          initials={initials || "VF"}
          src={avatarSrc}
          editable
          tooltip={t("profile.avatar.editTooltip")}
          labels={{
            name: t("profile.avatar.name"),
            saving: t("profile.avatar.saving"),
            saved: t("profile.avatar.saved"),
            error: t("profile.avatar.error"),
            unsupported: t("profile.avatar.unsupported"),
            tooLarge: t("profile.avatar.tooLarge"),
            ...loggedOutLabels(t),
          }}
        />
        <h1 id={NAME_ID} tabIndex={-1} data-focus-landing="" className="vf-page-hero-title">
          {`${user.firstName} ${user.lastName}`}
        </h1>
        <SacramentLine
          received={received}
          names={received.map((r) => t(receivedNameKey(r)))}
          label={t("profile.milestones.sacraments")}
          locale={locale}
        />
        <p className="vf-profile-email">{user.email}</p>
        <ProfileBadgeStrip
          badges={badges.map((b) => ({
            id: b.id,
            title: b.title,
            templateSlug: b.templateSlug,
          }))}
          label={t("profile.tab.milestones")}
          locale={locale}
        />
        <div className="vf-profile-actions">
          <Link href="/profile/settings" className="vf-btn vf-btn-sm vf-btn-ghost">
            {t("profile.tab.settings")}
          </Link>
          {/*
            Sign-out is also available in the mobile hamburger menu, but
            desktop users had no way to sign out without re-using the
            mobile menu — adding it here puts it within reach on every
            screen. Server Action so the Router Cache invalidates on the
            way out (see logoutAction in src/app/_actions/auth.ts).
          */}
          <form action={logoutAction}>
            <button type="submit" className="vf-btn vf-btn-sm vf-btn-ghost">
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </section>

      <div className="vf-dash-frame vf-fit-words">
        <div className="vf-dash">
          {sections.map((section) => (
            <section key={section.key} className="vf-panel">
              <h2 className="vf-subhead">{t(section.key)}</h2>
              <ul className="vf-rows">
                {section.tabs.map((tab) => (
                  <li key={tab.href}>
                    <Link href={tab.href} className="vf-dash-link">
                      <span className="min-w-0">{t(tab.key)}</span>
                      {typeof tab.count === "number" ? (
                        <span className="vf-dash-count">{tab.count}</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <div className="vf-profile-apps">
        <AppBadges t={t} />
      </div>
    </div>
  );
}
