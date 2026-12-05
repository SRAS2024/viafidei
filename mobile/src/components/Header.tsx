import { AppBar } from "./AppBar";

/**
 * 1.0's header, kept for one release as a thin wrapper around the 1.1 AppBar (DESIGN-1.1
 * §2.4): a tab's bar (the lockup and Search) or a pushed screen's (Back and Search).
 */
export function Header({
  mode = "tab",
  showSearch = true,
}: {
  mode?: "tab" | "stack";
  showSearch?: boolean;
}) {
  return <AppBar mode={mode} showSearch={showSearch} />;
}
