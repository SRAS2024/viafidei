import { Redirect } from "expo-router";

/**
 * 1.0's Account screen is now part of Profile (DESIGN-1.1 §2.6, §5.1: Account management):
 * an old link to /account lands there.
 */
export default function AccountIndex() {
  return <Redirect href="/profile" />;
}
