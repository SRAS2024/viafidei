import { GoalPage } from "@/goals/GoalPage";
import { useParam } from "@/routes/param";

/** One goal (1.4, design D5). */
export default function GoalScreen() {
  const id = useParam("id");
  return <GoalPage key={id} id={id} />;
}
