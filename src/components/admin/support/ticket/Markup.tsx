import type { ReactNode } from "react";

import type { MarkupBlock, MarkupInline } from "@/lib/support/markup";

/**
 * A message, reply or note drawn from the tree the server parsed it into
 * (`parseMarkup` for replies and notes, `plainTextBlocks` for what a
 * person wrote): React elements only — p, ul, ol, li, strong, em, br and
 * a — with every piece of text a text node React escapes. Nothing here ever
 * hands a string to the browser as HTML; there is no `innerHTML` anywhere in
 * the Support desk.
 *
 * A link is drawn only when its address is `https:` or `mailto:` (the parser
 * already refuses anything else; this checks again), opens a new tab for a
 * web page, and sends no referrer — the console's address never leaves with
 * a click. No hooks and no `'use client'`: the conversation draws it, a
 * Server Component.
 */

/** Only these two kinds of address are ever drawn as a link. */
export function isDrawnHref(href: string): boolean {
  return /^https:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s?#]+@[^\s?#]+$/i.test(href);
}

function inline(nodes: readonly MarkupInline[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}.${index}`;
    switch (node.type) {
      case "text":
        return node.text;
      case "break":
        return <br key={key} />;
      case "bold":
        return <strong key={key}>{inline(node.children, key)}</strong>;
      case "italic":
        return <em key={key}>{inline(node.children, key)}</em>;
      case "link": {
        const children = inline(node.children, key);
        if (!isDrawnHref(node.href)) return <span key={key}>{children}</span>;
        const web = /^https:/i.test(node.href);
        return (
          <a
            key={key}
            href={node.href}
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            {...(web ? { target: "_blank" } : {})}
          >
            {children}
            {web ? <span className="admin-sr"> (opens in a new tab)</span> : null}
          </a>
        );
      }
    }
  });
}

export interface MarkupViewProps {
  blocks: readonly MarkupBlock[];
  className?: string;
  /** Said when there is no text at all (a message that was only files). */
  empty?: string;
}

export function MarkupView({ blocks, className, empty = "No text." }: MarkupViewProps) {
  return (
    <div className={className === undefined ? "ticket-markup" : `ticket-markup ${className}`}>
      {blocks.length === 0 ? (
        <p className="small">{empty}</p>
      ) : (
        blocks.map((block, index) => {
          const key = `b${index}`;
          if (block.type === "paragraph") return <p key={key}>{inline(block.children, key)}</p>;
          const items = block.items.map((item, itemIndex) => (
            <li key={`${key}.${itemIndex}`}>{inline(item, `${key}.${itemIndex}`)}</li>
          ));
          return block.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>;
        })
      )}
    </div>
  );
}
