"use client";

import { useEffect } from "react";

/** Moves the focus to the page's heading once, so a screen reader starts with the outcome. */
export function FocusOnArrival() {
  useEffect(() => {
    const heading = document.querySelector<HTMLHeadingElement>("main h1, h1");
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: false });
  }, []);
  return null;
}
