import { cache } from "react";
import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";
import { requireUser } from "@/lib/auth";
import { dayInWords } from "@/lib/i18n/months";
import { getTranslator } from "@/lib/i18n/server";
import { listPageTitleFor } from "@/lib/content-shared/list-page";
import { listJournalEntriesByDate } from "@/lib/data/journal";
import { journalDateOf } from "@/lib/data/journal-date";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { ArrivalNotice } from "@/components/ui/ArrivalNotice";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHero } from "@/components/ui/PageHero";
import { LIST_PAGE_SIZE, Pagination, parsePageParam } from "@/components/ui/Pagination";
import { JournalEntries } from "./JournalEntries";
import { journalLabels } from "./labels";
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
  let shown: Awaited<ReturnType<typeof readEntries>> | null = null;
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
        <ArrivalNotice
          failed
          text={t("profile.journal.notSaved", {
            titleMax: formatJournalCount(JOURNAL_TITLE_MAX, locale),
            bodyMax: formatJournalCount(JOURNAL_BODY_MAX, locale),
          })}
        />
      ) : null}
      <JournalEntries
        draftKey={`new:${user.id}`}
        labels={journalLabels(t, locale, favoritesOnly)}
        filters={
          // The dashboard links straight to the favorites view, so the page has to
          // say which view it is showing, and offer the way back.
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
        }
        read={
          shown?.entries.map((e) => ({
            id: e.id,
            title: e.title,
            body: e.body,
            isFavorite: e.isFavorite,
            // The date the entry is listed by: the one given in an app, else the day it was
            // made. A calendar date, so no time zone may move it.
            date: journalDateOf(e),
            dateInWords: dayInWords(e.entryDate ?? e.createdAt, locale, { timeZone: "UTC" }),
          })) ?? null
        }
      />
      <Pagination
        t={t}
        basePath="/profile/journal"
        page={shown?.page ?? 1}
        totalPages={shown?.pageCount ?? 1}
        searchParams={{ filter: favoritesOnly ? "favorites" : undefined }}
      />
    </div>
  );
}
