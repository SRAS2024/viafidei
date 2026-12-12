import { EditGoalPage } from "@/goals/EditGoalPage";
import { useParam } from "@/routes/param";

/** Change a goal (1.4, design D5). */
export default function EditGoalScreen() {
  const id = useParam("id");
  return <EditGoalPage key={id} id={id} />;
}
