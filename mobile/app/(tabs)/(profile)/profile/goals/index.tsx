import { GoalsPage } from "@/goals/GoalsPage";
import { useParam } from "@/routes/param";

/**
 * Profile › Goals (1.4, design D5): In progress, or Completed (`?list=completed`, where a link to
 * the finished goals opens).
 */
export default function GoalsScreen() {
  const initial = useParam("list") === "completed" ? "completed" : "current";
  return <GoalsPage key={initial} initial={initial} />;
}
