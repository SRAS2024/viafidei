import { Stack } from "expo-router";

import { useStackOptions } from "@/shell/stack";

/**
 * The account screens' own stack (DESIGN-1.1 §2.6): sign in, sign up, forgot password,
 * verify email, the Agreement, Name, Change password and Delete account. The root stack
 * presents the group as a modal (a page sheet on iPad, full screen on a phone); each screen
 * shows Close on the left (Screen header="modal"), which closes the whole group.
 */
export default function AccountStack() {
  return <Stack screenOptions={useStackOptions()} />;
}
