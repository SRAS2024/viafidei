import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import { requireUser } from "@/lib/auth";
import { tPlural } from "@/lib/i18n/plural";
import { getTranslator } from "@/lib/i18n/server";
import { compareJournalByDate } from "@/lib/data/journal-date";
import { listCompletedGoalsForUser } from "@/lib/data/profile";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { PageHero } from "@/components/ui/PageHero";
import { logPageError } from "@/lib/observability/page-errors";
import { completedGoalLabels } from "../labels";
import { CompletedGoalList, type CompletedGoalView } from "./CompletedGoalList";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.tab.completedGoals") };
}

export default async function CompletedGoalsPage() {
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({
      route: "/profile/goals/completed",
      entityType: "User",
      error: err,
    });
  }
  if (!user) redirect("/login?next=/profile/goals/completed");
  await requireAgreementForPage(user.id, "/profile/goals/completed");
  const { t, locale } = await getTranslator();

  let goals: CompletedGoalView[] | null = null;
  try {
    const completed = await listCompletedGoalsForUser(user.id);
    goals = completed.map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description,
      completedAt: g.completedAt?.toISOString() ?? null,
      checklist: g.checklist.map((c) => ({
        id: c.id,
        label: c.label,
        isCompleted: c.isCompleted,
      })),
      journalHeading: tPlural(t, locale, "profile.goals.journalCount", g.journalEntries.length),
      journal: [...g.journalEntries].sort(compareJournalByDate).map((j) => ({
        id: j.id,
        title: j.title,
        body: j.body,
        createdAt: j.createdAt.toISOString(),
        entryDate: j.entryDate?.toISOString() ?? null,
      })),
    }));
  } catch (err) {
    logPageError({
      route: "/profile/goals/completed",
      entityType: "Goal",
      error: err,
    });
  }

  return (
    <div className="vf-column vf-fit-words">
      <ProfileBackLink label={t("profile.tab.goals")} href="/profile/goals" />
      <PageHero
        eyebrow={t("profile.title")}
        title={t("profile.tab.completedGoals")}
        subtitle={t("profile.goals.completedIntro")}
      />
      <CompletedGoalList read={goals} labels={completedGoalLabels(t, locale)} />
    </div>
  );
}
