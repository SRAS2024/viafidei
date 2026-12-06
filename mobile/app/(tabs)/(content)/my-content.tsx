import { Screen } from "@/components";
import { useT } from "@/i18n";

/** My Content (1.2): the prayers you pray, what you saved, and your reminders. Built by stream D. */
export default function MyContent() {
  const t = useT();
  return <Screen title={t("tabs.myContent")} header="tab" />;
}
