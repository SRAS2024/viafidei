import type { ReactNode } from "react";

/**
 * A sentence from the dictionary with a link where it says {link}, since each language puts
 * it where its own grammar does.
 */
export function SentenceWithLink({ sentence, link }: { sentence: string; link: ReactNode }) {
  const [before, after] = sentence.split("{link}");
  return (
    <>
      {before}
      {link}
      {after}
    </>
  );
}
