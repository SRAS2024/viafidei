import { AppBar } from "./AppBar";

/**
 * 1.0's header, kept as a thin wrapper around the AppBar (DESIGN-1.1 §2.4): a tab's first
 * page's bar (the lockup) or a pushed page's (Back). `showSearch` is kept for old callers; in
 * 1.2 only Explore's header carries the search bar (Screen header="explore").
 */
export function Header({
  mode = "tab",
}: {
  mode?: "tab" | "stack";
  /** @deprecated 1.2: the search bar is Explore's (Screen header="explore"). */
  showSearch?: boolean;
}) {
  return <AppBar mode={mode} />;
}
