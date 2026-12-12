import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
import { listMilestonesForUser } from "@/lib/data/profile";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { PageHero } from "@/components/ui/PageHero";
import { milestoneLabels, namedPresets } from "./labels";
import { MilestoneSection } from "./MilestoneSection";
import { logPageError } from "@/lib/observability/page-errors";

// Reads the auth session (cookies), so it can never be statically prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.tab.milestones") };
}

export default async function MilestonesPage() {
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({ route: "/profile/milestones", entityType: "User", error: err });
  }
  if (!user) redirect("/login?next=/profile/milestones");
  await requireAgreementForPage(user.id, "/profile/milestones");
  const { t, locale } = await getTranslator();
  let milestones: Awaited<ReturnType<typeof listMilestonesForUser>> | null = null;
  try {
    milestones = await listMilestonesForUser(user.id);
  } catch (err) {
    logPageError({ route: "/profile/milestones", entityType: "Milestone", error: err });
  }

  const sections = [
    {
      tier: "SACRAMENT" as const,
      heading: t("profile.milestones.sacraments"),
      presets: namedPresets(t, "sacrament"),
    },
    {
      tier: "SPIRITUAL" as const,
      heading: t("profile.milestones.spiritual"),
      presets: namedPresets(t, "spiritual"),
    },
    { tier: "PERSONAL" as const, heading: t("profile.milestones.personal"), presets: [] },
  ].map((section) => ({
    ...section,
    read:
      milestones
        ?.filter((m) => m.tier === section.tier)
        .map(({ id, slug, title, description }) => ({
          id,
          slug,
          // A preset is kept in English; its row names it as its chip does.
          name: section.presets.find((p) => p.slug === slug && p.title === title)?.name ?? title,
          description,
        })) ?? null,
  }));
  const labels = milestoneLabels(t, locale);

  return (
    <div className="vf-column vf-fit-words">
      <ProfileBackLink label={t("common.back")} />
      <PageHero eyebrow={t("profile.title")} title={t("profile.tab.milestones")} />

      {milestones ? null : (
        <p role="alert" className="vf-notice vf-notice-error mb-4">
          {labels.change.loadFailed}
        </p>
      )}
      {/* One section per kind of milestone: what can be recorded, then what has
          been. Headings would otherwise appear twice, once for each. */}
      <div className="vf-stack-related">
        {sections.map((section) => (
          <MilestoneSection key={section.tier} {...section} labels={labels} />
        ))}
      </div>
    </div>
  );
}
