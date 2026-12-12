/**
 * @vitest-environment jsdom
 */
/**
 * The Agreement on its page: the words that were agreed to, letter for letter. Only French's
 * spaces before : ; ! ? and inside « » are ones a line does not break at there, so that no line
 * of a phone begins with a colon.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AgreementBody } from "@/components/legal/AgreementBody";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { agreementTextFor } from "@/lib/legal/agreement";
import { parseAgreement, type AgreementDocument, type InlineRun } from "@/lib/legal/markdown";

afterEach(cleanup);

const words = (runs: readonly InlineRun[]) => runs.map((run) => run.text).join("");

/** Every paragraph, list item and table cell of the text, in its order. */
const linesOf = (doc: AgreementDocument): string[] =>
  [
    ...doc.preamble,
    ...doc.parts.flatMap((part) => [...part.blocks, ...part.sections.flatMap((s) => s.blocks)]),
  ].flatMap((block) => {
    if (block.kind === "paragraph") return [words(block.runs)];
    if (block.kind === "list") return block.items.map(words);
    return [block.head, ...block.rows].flatMap((row) => row.map(words));
  });

describe("the Agreement's words on a page", () => {
  it.each(SUPPORTED_LOCALES)("are the text's own, in %s", (locale) => {
    const doc = parseAgreement(agreementTextFor(locale)!.body);
    const { container } = render(<AgreementBody doc={doc} contentsLabel="" backLabel="" />);
    const shown = Array.from(
      container.querySelectorAll(".vf-reading p, .vf-reading li, .vf-reading th, .vf-reading td"),
    ).map((line) => line.textContent!);
    expect(shown.length).toBeGreaterThan(100);
    const own = linesOf(doc);
    expect(shown.map((line) => line.replaceAll(" ", " "))).toEqual(own);
    if (locale === "fr") {
      expect(shown.filter((line) => /[ ][:;!?»]|«[ ]/.test(line))).toEqual([]);
      expect(shown.some((line) => /« [^»]+ »/.test(line))).toBe(true);
    } else {
      expect(shown).toEqual(own);
    }
  });
});
