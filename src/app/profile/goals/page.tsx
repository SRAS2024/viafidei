import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
import { countCompletedGoalsForUser, listGoalsForUser } from "@/lib/data/profile";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { PageHero } from "@/components/ui/PageHero";
import { GoalManager } from "./GoalManager";
import type { ReadGoals } from "./goal-view";
import { goalLabels } from "./labels";
import { logPageError } from "@/lib/observability/page-errors";

// Reads the auth session (cookies), so it can never be statically prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.tab.goals") };
}

export default async function GoalsPage() {
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({ route: "/profile/goals", entityType: "User", error: err });
  }
  if (!user) redirect("/login?next=/profile/goals");
  await requireAgreementForPage(user.id, "/profile/goals");
  const { t, locale } = await getTranslator();
  let read: ReadGoals | null = null;
  try {
    const [goals, completedCount] = await Promise.all([
      listGoalsForUser(user.id),
      countCompletedGoalsForUser(user.id),
    ]);
    read = {
      goals: goals.map((g) => ({
        id: g.id,
        title: g.title,
        description: g.description,
        status: g.status,
        dueDate: g.dueDate?.toISOString() ?? null,
        updatedAt: g.updatedAt.toISOString(),
        checklist: g.checklist.map((c) => ({
          id: c.id,
          label: c.label,
          sortOrder: c.sortOrder,
          isCompleted: c.isCompleted,
        })),
      })),
      completedCount,
    };
  } catch (err) {
    logPageError({ route: "/profile/goals", entityType: "Goal", error: err });
  }

  return (
    <div className="vf-column vf-fit-words">
      <ProfileBackLink label={t("common.back")} />
      <PageHero eyebrow={t("profile.title")} title={t("profile.tab.goals")} />
      <GoalManager read={read} labels={goalLabels(t, locale)} />
    </div>
  );
}
