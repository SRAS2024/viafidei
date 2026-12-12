"use client";

import { useEffect, useId, useRef, useState } from "react";
import { visibleText } from "@/lib/content-shared/plain-text";
import { fill } from "@/lib/i18n/fill";
import type { ChangeLabels } from "./change-labels";
import { formatJournalCount } from "./journal/limits";

/**
 * How long a field's text may be. It is not the field's maxLength: a browser cuts pasted
 * text at that without a word, which to a reader who cannot see the field is writing simply
 * going missing. Too long a text stays, and what is wrong is said under it.
 */
export function useLimit<Field extends HTMLInputElement | HTMLTextAreaElement>(
  text: string,
  max: number,
  labels: Pick<ChangeLabels, "tooLong" | "locale">,
) {
  const id = useId();
  const ref = useRef<Field>(null);
  const [found, setFound] = useState<{ sentence: string; times: number } | null>(null);
  // What is counted is what gets sent.
  const { length } = visibleText(text);
  const fits = length <= max;

  // The sentence goes with its reason. Until then it stays as it was found: one that counted
  // along would be read out at every key.
  useEffect(() => {
    if (fits) setFound(null);
  }, [fits]);

  return {
    ref,
    /** Whether the text can be sent. If not, the reader is told, and each time they try. */
    check(): boolean {
      const [count, most] = [length, max].map((n) => formatJournalCount(n, labels.locale));
      setFound((last) =>
        fits
          ? null
          : {
              sentence: fill(labels.tooLong, { count, max: most }),
              times: (last?.times ?? 0) + 1,
            },
      );
      return fits;
    },
    /** For the field, with `ref`. */
    aria: {
      "aria-invalid": found ? true : undefined,
      "aria-describedby": found ? id : undefined,
    },
    /** For under the field. */
    problem: found ? (
      <p key={found.times} id={id} role="alert" className="vf-field-error">
        {found.sentence}
      </p>
    ) : null,
  };
}

/** Whether everything can be sent. Focus goes to the first field that has to be shortened. */
export function allFit(
  ...limits: { check(): boolean; ref: { current: HTMLElement | null } }[]
): boolean {
  const over = limits.filter((limit) => !limit.check());
  over[0]?.ref.current?.focus();
  return over.length === 0;
}
