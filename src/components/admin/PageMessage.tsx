"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * What the last form did, at the top of the page it came back to. The focus lands on it as
 * the page loads, so VoiceOver reads it once and straight away, and reading on from there
 * reaches the page. It is not a live region: that would say it a second time.
 */
export function PageMessage({
  tone = "done",
  children,
}: {
  tone?: "done" | "problem";
  children: ReactNode;
}) {
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => message.current?.focus(), []);
  return (
    <p
      ref={message}
      tabIndex={-1}
      className={tone === "problem" ? "admin__notice admin__error" : "admin__notice"}
      data-tone={tone}
    >
      {children}
    </p>
  );
}
