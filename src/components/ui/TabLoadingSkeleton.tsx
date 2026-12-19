import { getTranslator } from "@/lib/i18n/server";
import { addWordsKey, ITEM_SLUG, SACRAMENT_KEYS } from "@/lib/sacraments/received";

import { eyebrowClass } from "./eyebrow";
import { LoadingStatus } from "./LoadingStatus";
import { heroLabel } from "./PageHero";
import { gridClass, type GridColumns } from "./PaginatedGrid";
import { SacramentAddPlaceholder } from "./SacramentAddPlaceholder";

export { LoadingStatus };

/**
 * One line of text that has not arrived yet. It sits inside the finished card's own
 * classes, so the line box it holds open is the real line's, at any text size; only
 * its width is a guess.
 */
function Line({ width }: { width: string }) {
  return <span className="vf-skeleton inline-block h-[0.62em] align-middle" style={{ width }} />;
}

/** Enough different lengths that a column of placeholders does not look ruled. */
const META_WIDTHS = ["60%", "42%", "50%"];
const SUMMARY_WIDTHS = ["100%", "92%", "100%", "75%"];

/**
 * Reusable tab loading skeleton (spec §19).
 *
 * Shown while a public tab's data fetch is in flight. It reserves what the
 * loaded page will occupy: the same hero, the same search and filter, any section
 * heading, and the same grid of the same cards, so nothing rearranges when the
 * content arrives. It holds the rest of the window as well, so the footer waits
 * below it rather than standing mid-screen until the cards push it away. Keeps the
 * page reverent — no pulsing animation that distracts from the prayer-room feeling.
 */
export async function TabLoadingSkeleton({
  title,
  eyebrow,
  subtitle,
  cards = 6,
  columns = 3,
  controls = true,
  filterWidth,
  filterLabels,
  controlsNote = false,
  heading,
  titleLines = 1,
  metaLines = 1,
  themeLines = 0,
  summary = true,
  lede = true,
}: {
  title: string;
  /** The loaded page's label and sentence, so its heading takes the same height. */
  eyebrow?: string;
  subtitle?: string;
  /** False when the loaded page has no sentence under its title, so none is held for it. */
  lede?: boolean;
  cards?: number;
  /** The loaded page's grid. */
  columns?: GridColumns;
  /** Whether the loaded page has a search row above its grid. */
  controls?: boolean;
  /** How wide the filter beside the search is, when the page has one: the search moves over for it. */
  filterWidth?: string;
  /** The words of a row of chips, in place of a width: chips wrap as their words require. */
  filterLabels?: readonly string[];
  /** Whether a line of text closes the control area (the way to /novenas from /devotions). */
  controlsNote?: boolean;
  /** The heading of the section the loaded page's first cards sit under. */
  heading?: string;
  /** The lines a title usually takes on this list. */
  titleLines?: number;
  /** The short lines under a title: a label, a patronage, a feast day. */
  metaLines?: number;
  /** The lines of a thematic sentence under the title (a novena's intention). */
  themeLines?: number;
  /** Whether the loaded page's cards carry a description preview and its action. */
  summary?: boolean;
}) {
  const { t } = await getTranslator();
  const label = heroLabel(eyebrow, title);
  const loading = t("common.loadingContent");
  return (
    <>
      <LoadingStatus>{loading}</LoadingStatus>
      <div aria-busy="true" className="vf-loading-page" data-testid="tab-loading">
        <div className="vf-page-hero">
          {label ? <p className={eyebrowClass(label)}>{label}</p> : null}
          <h1 className="vf-page-hero-title text-ink">{title}</h1>
          {/* Holds the place of a sentence the page has no text for yet. The status has said it. */}
          {subtitle ? (
            <p className="vf-page-hero-lede">{subtitle}</p>
          ) : lede ? (
            <p className="vf-page-hero-lede" aria-hidden="true">
              {loading}
            </p>
          ) : null}
        </div>
        {controls ? (
          <div className="vf-list-controls" aria-hidden="true">
            <div className="flex min-w-0 max-w-xl flex-1 basis-[22rem] gap-1.5">
              <span className="vf-skeleton h-11 min-w-0 flex-1" />
              <span className="vf-skeleton h-11 w-[2.875rem] sm:w-[7.7375rem]" />
            </div>
            {filterWidth ? (
              <span className="vf-skeleton h-11 max-w-full" style={{ width: filterWidth }} />
            ) : null}
            {filterLabels ? (
              <div className="pointer-events-none flex flex-wrap justify-center gap-1.5">
                {filterLabels.map((label) => (
                  <span key={label} className="vf-chip vf-skeleton border-transparent">
                    <span className="invisible">{label}</span>
                  </span>
                ))}
              </div>
            ) : null}
            {controlsNote ? (
              <p className="basis-full text-center font-serif text-[length:var(--fs-note)]">
                <Line width="19rem" />
              </p>
            ) : null}
          </div>
        ) : null}
        {heading ? (
          <div className="vf-section-head" aria-hidden="true">
            <h2 className="vf-section-title">{heading}</h2>
          </div>
        ) : null}
        <ul className={gridClass(columns)} data-testid="tab-loading-cards" aria-hidden="true">
          {Array.from({ length: cards }).map((_, i) => (
            <li key={i}>
              <div className="vf-entry" data-testid="tab-loading-card">
                <p className="vf-entry-title">
                  {Array.from({ length: titleLines }).map((_, line) => (
                    <span key={line} className="block">
                      <Line width={line === titleLines - 1 ? "55%" : "85%"} />
                    </span>
                  ))}
                </p>
                {Array.from({ length: metaLines }).map((_, line) => (
                  <p key={line} className="vf-entry-meta">
                    <Line width={META_WIDTHS[line % META_WIDTHS.length]!} />
                  </p>
                ))}
                {themeLines > 0 ? (
                  <p className="vf-entry-theme">
                    {Array.from({ length: themeLines }).map((_, line) => (
                      <span key={line} className="block">
                        <Line width="70%" />
                      </span>
                    ))}
                  </p>
                ) : null}
                {summary ? (
                  <>
                    <p className="vf-entry-summary" data-testid="tab-loading-summary">
                      {SUMMARY_WIDTHS.map((width, line) => (
                        <span key={line} className="block">
                          <Line width={width} />
                        </span>
                      ))}
                    </p>
                    <p className="vf-entry-action">
                      <Line width="3rem" />
                    </p>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/**
 * A button of the actions row under a reading page's title. `sacramentAdd` is the add control
 * of the seven sacraments' pages, in place of Save (SacramentAddButton).
 */
export type DetailAction = "prayAlong" | "share" | "favorite" | "sacramentAdd";

/**
 * What a reading page's placeholder holds room for: the parts its finished page opens
 * with, in their own classes, so each lands where its placeholder stood. Only what the
 * page shows above its text is described; the text itself is lines of its own type.
 */
export interface DetailSkeletonShape {
  /** A label over the title: a guide's "Rosary", a novena's "Novena". */
  eyebrow?: boolean;
  /** The lines the title usually takes. */
  titleLines?: number;
  /** A line of details under the title ("8 steps · About 20 minutes"). */
  meta?: boolean;
  /** Labelled facts under the title (patron of, feast day): how many. */
  facts?: number;
  /** The buttons under the title, in their order. */
  actions?: readonly DetailAction[];
  /** The lines of the sentence under the buttons. */
  lede?: number;
  /** Language chips over a prayer's text (its Latin): how many. */
  chips?: number;
  /** What the page then opens with: a prayer's lines or a reading's paragraphs. */
  body?: "prayer" | "reading";
}

/** Widths for the lines of a paragraph, so a column of them does not look ruled. */
const READING_WIDTHS = ["100%", "96%", "100%", "92%", "100%", "97%", "100%", "64%"];
/** A prayer's lines are its own: short, and of every length. */
const PRAYER_WIDTHS = ["88%", "72%", "94%", "58%", "84%", "90%", "66%", "80%", "92%", "48%"];

/**
 * A button that has not arrived yet: the real button's classes and its words, unseen,
 * so it is the very size of the button that takes its place, at any text size and in
 * any language. Wrapped as the real buttons are (ShareButton and SaveButton each sit
 * in a box of their own), so the row takes the same height.
 */
function ControlPlaceholder({ label, glyph = false }: { label: string; glyph?: boolean }) {
  return (
    <div>
      <span className="vf-btn vf-btn-sm vf-skeleton-control">
        {glyph ? <span className="vf-skeleton-glyph" /> : null}
        <span className="invisible">{label}</span>
      </span>
    </div>
  );
}

/**
 * The loading placeholder of a reading page: the same centred column, and the parts its
 * finished page opens with in the places they will take: the label, the title, the facts,
 * the row of buttons, the language chips and the first lines of text. It holds the rest
 * of the window too, so the footer does not stand in the middle of the screen while the
 * page is on its way and then jump away. A screen reader is told it is loading, in the
 * reader's language; the shapes are hidden from it. The label and the row of buttons go
 * by names of their own (.vf-skeleton-eyebrow, .vf-skeleton-actions) at the page's own
 * measures: while a page streams in, the placeholder and the page are both in the
 * document for a moment, and whatever looks for the page's label or buttons must find
 * the page's.
 */
export async function DetailLoadingSkeleton({
  title,
  eyebrow = false,
  titleLines = 1,
  meta = false,
  facts = 0,
  actions = ["share", "favorite"],
  lede = 0,
  chips = 0,
  body = "reading",
}: { title?: string } & DetailSkeletonShape) {
  const { t } = await getTranslator();
  const labels: Record<Exclude<DetailAction, "sacramentAdd">, string> = {
    prayAlong: "",
    share: t("share.action"),
    favorite: t("save.favorite"),
  };
  const widths = body === "prayer" ? PRAYER_WIDTHS : READING_WIDTHS;
  return (
    <>
      <LoadingStatus>{t("common.loading")}</LoadingStatus>
      <div aria-busy="true" className="vf-detail vf-loading-page" data-testid="detail-loading">
        <div className="vf-detail-header">
          {title ? (
            <h1 className="vf-detail-title text-ink">{title}</h1>
          ) : (
            <>
              {eyebrow ? (
                <p className="vf-skeleton-eyebrow" aria-hidden="true">
                  <Line width="6rem" />
                </p>
              ) : null}
              <p className="vf-detail-title vf-skeleton-heading" aria-hidden="true">
                {Array.from({ length: titleLines }).map((_, line) => (
                  <span key={line} className="block">
                    <Line width={line === titleLines - 1 ? "62%" : "88%"} />
                  </span>
                ))}
              </p>
            </>
          )}
          {meta ? (
            <p className="vf-detail-meta" aria-hidden="true">
              <Line width="11rem" />
            </p>
          ) : null}
          {facts > 0 ? (
            <dl className="vf-facts" aria-hidden="true">
              {Array.from({ length: facts }).map((_, i) => (
                <div key={i} className="contents">
                  <dt>
                    <Line width="4.5rem" />
                  </dt>
                  <dd>
                    <Line width={META_WIDTHS[i % META_WIDTHS.length]!} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {actions.length > 0 ? (
            <div className="vf-skeleton-actions" aria-hidden="true">
              {actions.map((action) =>
                action === "prayAlong" ? (
                  <span key={action} className="vf-pray-along">
                    <span className="vf-btn vf-btn-sm vf-pray-along-button vf-skeleton-control" />
                  </span>
                ) : action === "sacramentAdd" ? (
                  <SacramentAddPlaceholder
                    key={action}
                    words={Object.fromEntries(
                      SACRAMENT_KEYS.map((key) => [ITEM_SLUG[key], t(addWordsKey(key))]),
                    )}
                  >
                    <ControlPlaceholder label={labels.favorite} />
                  </SacramentAddPlaceholder>
                ) : (
                  <ControlPlaceholder
                    key={action}
                    label={labels[action]}
                    glyph={action === "share"}
                  />
                ),
              )}
            </div>
          ) : null}
          {lede > 0 ? (
            <p className="vf-lede" aria-hidden="true">
              {Array.from({ length: lede }).map((_, line) => (
                <span key={line} className="block">
                  <Line width={line === lede - 1 ? "70%" : "100%"} />
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <div aria-hidden="true">
          {body === "prayer" ? (
            <div className="vf-prayer-block">
              {chips > 0 ? (
                <div className="vf-language-chips">
                  {Array.from({ length: chips }).map((_, i) => (
                    <span key={i} className="vf-btn vf-btn-sm vf-skeleton-control">
                      <span className="invisible">{t("prayerLanguage.la")}</span>
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="vf-prayer">
                <p>
                  {widths.map((width, line) => (
                    <span key={line} className="block">
                      <Line width={width} />
                    </span>
                  ))}
                </p>
              </div>
            </div>
          ) : (
            <section className="vf-detail-section">
              <div className="vf-reading">
                <p>
                  {widths.map((width, line) => (
                    <span key={line} className="block">
                      <Line width={width} />
                    </span>
                  ))}
                </p>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Reusable "tab still building content" empty state (spec §19).
 *
 * Renders when the strict public query returns zero rows. The
 * message explains that the factory is still building content —
 * unlike a hard "not found", this state is expected on a fresh
 * deployment.
 */
export function TabEmptyState({
  title,
  description = "The factory is still building content for this tab. Check back soon.",
}: {
  title: string;
  description?: string;
}) {
  return (
    <div
      className="vf-card col-span-full rounded-sm px-6 py-8 text-center font-serif text-ink-soft"
      data-testid="tab-empty-state"
    >
      <h2 className="vf-subhead text-ink">{title}</h2>
      <p className="mx-auto max-w-reading">{description}</p>
    </div>
  );
}
