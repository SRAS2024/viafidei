import { Redirect } from "expo-router";

/**
 * 1.1's Profile › Reminders. Since 1.2 everything it held is in My Content: the prayers you
 * pray with their reminders (Add a prayer, each card's switch, Edit), the daily readings with
 * the week kept on this device (their card says so, or that the Church has none yet), the
 * Hours once the website serves them, and the notices about notifications and exact alarms.
 * An old link here opens My Content (an incoming /reminders link is sent there already).
 */
export default function RemindersScreen() {
  return <Redirect href="/my-content" />;
}
