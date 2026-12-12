import Link from "next/link";

import { holdMarks } from "@/lib/i18n/typography";
import type { AgreementBlock, AgreementDocument, InlineRun } from "@/lib/legal/markdown";

/**
 * The Agreement as a page: one heading per part (level 2) and per section (level 3),
 * each with an anchor id, so VoiceOver's rotor and a link such as /agreement#section-21
 * go straight to it. A section is also reached by its English heading's slug
 * (/privacy#38-deleting-your-account): an empty anchor just before the heading, so the
 * page scrolls to the same place and VoiceOver lands on the heading itself. Built from
 * the parsed text, never from raw HTML.
 */

function Runs({ runs }: { runs: readonly InlineRun[] }) {
  return (
    <>
      {runs.map((run, i) => {
        const text = holdMarks(run.text);
        const inner = run.href ? (
          <a href={run.href} className="vf-link">
            {text}
          </a>
        ) : (
          text
        );
        return run.bold ? <strong key={i}>{inner}</strong> : <span key={i}>{inner}</span>;
      })}
    </>
  );
}

function Block({ block }: { block: AgreementBlock }) {
  if (block.kind === "paragraph") {
    return (
      <p>
        <Runs runs={block.runs} />
      </p>
    );
  }
  if (block.kind === "list") {
    return (
      <ul>
        {block.items.map((item, i) => (
          <li key={i}>
            <Runs runs={item} />
          </li>
        ))}
      </ul>
    );
  }
  // Where the page is narrow for its text, globals.css stands each row by itself. Elements
  // whose display is no longer a table's lose their part in it for a screen reader, so the
  // table, its rows and their cells each say their role.
  return (
    <div className="vf-agreement-table">
      <table role="table">
        <thead>
          <tr role="row">
            {block.head.map((cell, i) => (
              <th key={i} scope="col" role="columnheader">
                <Runs runs={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r} role="row">
              {row.map((cell, c) =>
                c === 0 ? (
                  <th key={c} scope="row" role="rowheader">
                    <Runs runs={cell} />
                  </th>
                ) : (
                  <td key={c} role="cell">
                    <Runs runs={cell} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AgreementBody({
  doc,
  partIds,
  partLinks,
  contentsLabel,
  backLabel,
  showPreamble = true,
  chromeLang,
}: {
  doc: AgreementDocument;
  /** Only these parts (for /terms and /privacy); all when omitted. */
  partIds?: readonly string[];
  /** Where a part that is not shown here is: the contents link to it in its place. */
  partLinks?: Readonly<Record<string, string>>;
  contentsLabel: string;
  backLabel: string;
  showPreamble?: boolean;
  /** The language of the labels when it differs from the Agreement's words. */
  chromeLang?: string;
}) {
  const shown = (id: string) => !partIds || partIds.includes(id);
  const parts = doc.parts.filter((p) => shown(p.id));
  const contents = doc.parts.filter((p) => shown(p.id) || partLinks?.[p.id]);
  return (
    <div className="vf-agreement">
      {showPreamble && doc.preamble.length ? (
        <div className="vf-reading break-words">
          {doc.preamble.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </div>
      ) : null}

      <nav aria-labelledby="agreement-contents" className="vf-agreement-contents">
        <h2 id="agreement-contents" className="vf-subhead" lang={chromeLang}>
          {contentsLabel}
        </h2>
        <ul>
          {contents.map((part) =>
            shown(part.id) ? (
              <li key={part.id}>
                <a href={`#${part.id}`} className="vf-link">
                  {holdMarks(part.heading)}
                </a>
                <ul>
                  {part.sections.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`} className="vf-link">
                        {holdMarks(s.heading)}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ) : (
              <li key={part.id}>
                <Link href={partLinks![part.id]!} className="vf-link">
                  {holdMarks(part.heading)}
                </Link>
              </li>
            ),
          )}
        </ul>
      </nav>

      {parts.map((part) => (
        <section key={part.id} aria-labelledby={part.id} className="vf-agreement-part">
          <h2 id={part.id} className="vf-agreement-part-heading" tabIndex={-1}>
            {holdMarks(part.heading)}
          </h2>
          {part.blocks.length ? (
            <div className="vf-reading break-words">
              {part.blocks.map((block, i) => (
                <Block key={i} block={block} />
              ))}
            </div>
          ) : null}
          {part.sections.map((s) => (
            <section key={s.id} className="vf-detail-section">
              {s.alias ? (
                <span id={s.alias} className="vf-agreement-anchor" aria-hidden="true" />
              ) : null}
              <h3 id={s.id} className="vf-subhead" tabIndex={-1}>
                {holdMarks(s.heading)}
              </h3>
              <div className="vf-reading break-words">
                {s.blocks.map((block, i) => (
                  <Block key={i} block={block} />
                ))}
              </div>
            </section>
          ))}
          <p className="vf-agreement-back">
            <a href="#agreement-contents" className="vf-link-action" lang={chromeLang}>
              {backLabel}
            </a>
          </p>
        </section>
      ))}
    </div>
  );
}
