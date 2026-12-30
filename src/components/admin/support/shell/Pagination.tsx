import type { PageWindow } from "@/lib/support/pagination";

import { NEXT_PAGES, PAGES_LABEL, PREVIOUS_PAGES, paginationModel } from "./model";

/**
 * The page buttons of Escalated, Closed and History: small squares in windows of five,
 * `< 1 2 3 4 5 >`, where `<` is dimmed in the first window, `>` is dimmed while no page lies
 * beyond the window, and otherwise `>` moves on to `6 7 8 9 10` (and `<` back).
 *
 * A `nav` named "Pages" holding a list. Each square is a link ("Page 3"), the open one marked
 * `aria-current="page"`; `<` and `>` are links named for the pages they reach ("Next pages, 6 to
 * 10"). A dimmed arrow is a disabled button, which VoiceOver reads as "Previous pages, dimmed,
 * button" and which takes no Tab stop. Plain GET links, so the buttons work without JavaScript
 * and every page has an address of its own.
 */
export function Pagination({ path, window }: { path: string; window: PageWindow }) {
  const model = paginationModel(path, window);
  return (
    <nav className="desk-pages" aria-label={PAGES_LABEL}>
      {/* role="list": Safari drops the list role from a <ul> styled without bullets. */}
      <ul role="list">
        <li>
          {model.previous === null ? (
            <button
              className="desk-pages__arrow"
              type="button"
              disabled
              aria-label={PREVIOUS_PAGES}
            >
              <span aria-hidden="true">&lt;</span>
            </button>
          ) : (
            <a
              className="desk-pages__arrow"
              href={model.previous.href}
              aria-label={model.previous.label}
            >
              <span aria-hidden="true">&lt;</span>
            </a>
          )}
        </li>
        {model.pages.map((button) => (
          <li key={button.page}>
            <a
              href={button.href}
              aria-label={button.label}
              aria-current={button.current ? "page" : undefined}
            >
              {button.page}
            </a>
          </li>
        ))}
        <li>
          {model.next === null ? (
            <button className="desk-pages__arrow" type="button" disabled aria-label={NEXT_PAGES}>
              <span aria-hidden="true">&gt;</span>
            </button>
          ) : (
            <a className="desk-pages__arrow" href={model.next.href} aria-label={model.next.label}>
              <span aria-hidden="true">&gt;</span>
            </a>
          )}
        </li>
      </ul>
    </nav>
  );
}
