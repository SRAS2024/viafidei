"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The heading over a list, with its count. A search, a filter and a link to another page of
 * the list come back with `fresh=1` in the address, and the focus then lands here as the page
 * loads: VoiceOver says what was found, once, and the next thing it reads is the list itself.
 */
export function ResultsHeading({
  id,
  fresh,
  children,
}: {
  id: string;
  fresh: string | string[] | undefined;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const arrived = fresh === "1";
  useEffect(() => {
    if (arrived) heading.current?.focus();
  }, [arrived]);
  return (
    <h2 ref={heading} id={id} tabIndex={arrived ? -1 : undefined}>
      {children}
    </h2>
  );
}
