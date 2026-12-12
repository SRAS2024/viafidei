import { cache } from "react";
import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
import { listPageTitleFor } from "@/lib/content-shared/list-page";
import { listJournalEntriesByDate } from "@/lib/data/journal";
import { journalDateOf } from "@/lib/data/journal-date";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHero } from "@/components/ui/PageHero";
import { LIST_PAGE_SIZE, Pagination, parsePageParam } from "@/components/ui/Pagination";
import { JournalEditor } from "./JournalEditor";
import { JournalDeleteButton } from "./JournalDeleteButton";
import { JournalEditButton } from "./JournalEditButton";
import { JournalFavoriteButton } from "./JournalFavoriteButton";
import { JOURNAL_BODY_MAX, JOURNAL_TITLE_MAX, formatJournalCount } from "./limits";
import { logPageError } from "@/lib/observability/page-errors";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ filter?: string; error?: string; page?: string }>;

/** One page of the entries, read once for the tab's title and the page itself. */
const readEntries = cache(async (userId: string, favoritesOnly: boolean, asked: number) => {
  const read = (page: number) =>
    listJournalEntriesByDate(userId, {
      favoritesOnly,
      take: LIST_PAGE_SIZE,
      skip: (page - 1) * LIST_PAGE_SIZE,
    });
  const { total, entries } = await read(asked);
  const pageCount = Math.max(1, Math.ceil(total / LIST_PAGE_SIZE));
  // Past the end is the last page: what was on this one may just have been deleted.
  const page = Math.min(asked, pageCount);
  return { page, pageCount, entries: page === asked ? entries : (await read(page)).entries };
});

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }) {
  const { t, locale } = await getTranslator();
  const { filter, page } = await searchParams;
  const asked = parsePageParam(page);
  return {
    title: await listPageTitleFor(
      { name: t("profile.tab.journal"), t, locale },
      asked > 1,
      async () => {
        const user = await requireUser();
        return { pages: user ? [await readEntries(user.id, filter === "favorites", asked)] : [] };
      },
    ),
  };
}

export default async function JournalPage({ searchParams }: { searchParams: SearchParams }) {
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({ route: "/profile/journal", entityType: "User", error: err });
  }
  if (!user) redirect("/login?next=/profile/journal");
  await requireAgreementForPage(user.id, "/profile/journal");
  const { t, locale } = await getTranslator();
  const { filter, error, page } = await searchParams;

  const favoritesOnly = filter === "favorites";
  const saveLabels = {
    titleTooLong: t("profile.journal.titleTooLong"),
    bodyTooLong: t("profile.journal.bodyTooLong"),
    signedOut: t("profile.journal.signedOut"),
    logInNewTab: t("profile.journal.logInNewTab"),
    agreementNeeded: t("agreement.interstitialLead"),
    acceptNewTab: t("agreement.acceptNewTab"),
    rateLimited: t("profile.journal.rateLimited"),
    saveFailed: t("profile.journal.saveFailed"),
    serverFailed: t("profile.journal.serverFailed"),
    draftBack: t("profile.journal.draftBack"),
    leaveWarning: t("profile.journal.leaveWarning"),
    locale,
  };
  let shown: Awaited<ReturnType<typeof readEntries>> = { page: 1, pageCount: 1, entries: [] };
  try {
    shown = await readEntries(user.id, favoritesOnly, parsePageParam(page));
  } catch (err) {
    logPageError({ route: "/profile/journal", entityType: "JournalEntry", error: err });
  }

  return (
    <div className="vf-column">
      <ProfileBackLink label={t("common.back")} />
      <PageHero eyebrow={t("profile.title")} title={t("profile.tab.journal")} />
      {/* The form saves by fetch and stays open when that fails. This is for a plain
          post, which only a client without script can send: all that is left to do for
          it is to say what happened. */}
      {error === "not_saved" ? (
        <p role="alert" className="vf-notice vf-notice-error mb-4">
          {t("profile.journal.notSaved", {
            titleMax: formatJournalCount(JOURNAL_TITLE_MAX, locale),
            bodyMax: formatJournalCount(JOURNAL_BODY_MAX, locale),
          })}
        </p>
      ) : null}
      <div className="vf-toolbar">
        <JournalEditor
          draftKey={`new:${user.id}`}
          labels={{
            title: t("profile.journal.title"),
            body: t("profile.journal.body"),
            save: t("profile.journal.save"),
            cancel: t("profile.journal.cancel"),
            newEntry: t("profile.journal.newEntry"),
            saved: t("profile.journal.saved"),
            ...saveLabels,
          }}
        />
        {/* The dashboard links straight to the favorites view, so the page has to
            say which view it is showing, and offer the way back. */}
        <FilterChips
          ariaLabel={t("profile.tab.journal")}
          triggerLabel={t("common.filter")}
          activeKey={favoritesOnly ? "favorites" : "all"}
          items={[
            { key: "all", label: t("profile.tab.journal"), href: "/profile/journal" },
            {
              key: "favorites",
              label: t("profile.tab.journalFavorites"),
              href: "/profile/journal?filter=favorites",
            },
          ]}
        />
      </div>
      {shown.entries.length === 0 ? (
        <p className="vf-section-lede text-center">
          {favoritesOnly ? t("profile.journal.emptyFavorites") : t("profile.journal.empty")}
        </p>
      ) : (
        <div className="vf-panel-list">
          {shown.entries.map((e) => (
            <article key={e.id} className="vf-panel">
              <h2 className="vf-entry-title">{e.title}</h2>
              <p className="vf-entry-meta">
                {/* The date the entry is listed by: the one given in an app, else the day it
                    was made. A calendar date, so no time zone may move it. */}
                <time dateTime={journalDateOf(e)}>
                  {(e.entryDate ?? e.createdAt).toLocaleDateString(locale, {
                    dateStyle: "long",
                    timeZone: "UTC",
                  })}
                </time>
              </p>
              <p className="vf-panel-text whitespace-pre-wrap">{e.body}</p>
              <div className="vf-panel-actions">
                {/* First in the row: while open it takes a whole line above the
                    other actions. */}
                <JournalEditButton
                  entryId={e.id}
                  initialTitle={e.title}
                  initialBody={e.body}
                  labels={{
                    edit: t("profile.journal.edit"),
                    title: t("profile.journal.title"),
                    body: t("profile.journal.body"),
                    save: t("profile.journal.save"),
                    cancel: t("profile.journal.cancel"),
                    saved: t("profile.journal.saved"),
                    ...saveLabels,
                  }}
                />
                <JournalFavoriteButton
                  entryId={e.id}
                  entryTitle={e.title}
                  isFavorite={e.isFavorite}
                  favoriteLabel={t("profile.journal.favorite")}
                  failedLabel={t("save.failed")}
                />
                <a
                  href={`/api/journal/${e.id}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vf-btn vf-btn-sm vf-btn-ghost"
                  // A function, so a "$" in the reader's title stays a plain character.
                  aria-label={t("profile.journal.pdfLabel").replace("{title}", () => e.title)}
                >
                  PDF
                </a>
                <JournalDeleteButton
                  entryId={e.id}
                  entryTitle={e.title}
                  labels={{
                    delete: t("profile.journal.delete"),
                    cancel: t("profile.journal.cancel"),
                    confirmTitle: t("profile.journal.deleteTitle"),
                    confirmBody: t("profile.journal.deleteBody"),
                  }}
                />
              </div>
            </article>
          ))}
        </div>
      )}
      <Pagination
        t={t}
        basePath="/profile/journal"
        page={shown.page}
        totalPages={shown.pageCount}
        searchParams={{ filter: favoritesOnly ? "favorites" : undefined }}
      />
    </div>
  );
}
