/**
 * @vitest-environment jsdom
 */
/**
 * Among many buttons of one kind, each says what it acts on ("Delete: Pray daily"). The name
 * is put together on the page, so the colon between the two is the page's language's own: a
 * space before it in French, a full-width one in Chinese.
 */
import type { ReactElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { FavoritesBrowser } from "@/app/profile/favorites/FavoritesBrowser";
import { GoalManager } from "@/app/profile/goals/GoalManager";
import { CompletedGoalList } from "@/app/profile/goals/completed/CompletedGoalList";
import { completedGoalLabels, goalLabels } from "@/app/profile/goals/labels";
import { JournalEntries } from "@/app/profile/journal/JournalEntries";
import { journalLabels } from "@/app/profile/journal/labels";
import { milestoneLabels, namedPresets } from "@/app/profile/milestones/labels";
import { MilestoneSection } from "@/app/profile/milestones/MilestoneSection";
import { ProfileBadgeStrip } from "@/components/profile/ProfileBadgeStrip";
import { FilterChips } from "@/components/ui/FilterChips";
import { PrayerLanguageProvider } from "@/components/ui/PrayerLanguageChips";
import { createTranslator } from "@/lib/i18n/translator";

afterEach(cleanup);

const TITLE = "Pray daily";

describe.each([
  ["en", ": "],
  ["fr", " : "],
  ["zh", "："],
] as const)("the name of a button and what it acts on, in %s", (locale, colon) => {
  const t = createTranslator(locale);

  /** Every name a screen reader is given there, letter for letter. */
  const namesIn = (page: ReactElement) =>
    Array.from(render(page).container.querySelectorAll("[aria-label]")).map((element) =>
      element.getAttribute("aria-label"),
    );

  it("are joined by its colon on a goal's card", () => {
    const goal = {
      id: "g1",
      title: TITLE,
      description: null,
      status: "ACTIVE" as const,
      dueDate: null,
      checklist: [{ id: "c1", label: "Find the rosary", sortOrder: 0, isCompleted: false }],
    };
    const names = namesIn(
      <GoalManager read={{ goals: [goal], completedCount: 0 }} labels={goalLabels(t, locale)} />,
    );
    for (const action of ["edit", "complete", "archive", "delete", "openJournal"]) {
      expect(names).toContain(`${t(`profile.goals.${action}`)}${colon}${TITLE}`);
    }
    expect(names).toContain(`${goalLabels(t, locale).remove}${colon}Find the rosary`);
  });

  it("are joined by its colon on a finished goal", () => {
    const goal = {
      id: "g1",
      title: TITLE,
      description: null,
      completedAt: null,
      checklist: [],
      journalHeading: "",
      journal: [],
    };
    expect(
      namesIn(<CompletedGoalList read={[goal]} labels={completedGoalLabels(t, locale)} />),
    ).toContain(`${completedGoalLabels(t, locale).delete}${colon}${TITLE}`);
  });

  it("are joined by its colon on a journal entry", () => {
    const entry = {
      id: "e1",
      title: TITLE,
      body: "Words",
      isFavorite: false,
      date: "2026-12-07",
      dateInWords: "December 7, 2026",
    };
    const names = namesIn(
      <JournalEntries
        draftKey="new:u1"
        filters={null}
        read={[entry]}
        labels={journalLabels(t, locale, false)}
      />,
    );
    for (const action of ["edit", "favorite", "delete"]) {
      expect(names).toContain(`${t(`profile.journal.${action}`)}${colon}${TITLE}`);
    }
  });

  it("are joined by its colon among the milestones", () => {
    const labels = milestoneLabels(t, locale);
    const heading = t("profile.milestones.sacraments");
    const presets = namedPresets(t, "sacrament");
    const baptism = { id: "m1", slug: "baptism", name: presets[0]!.name, description: null };
    expect(presets[0]!.slug).toBe(baptism.slug);
    const names = namesIn(
      <MilestoneSection
        tier="SACRAMENT"
        heading={heading}
        presets={presets}
        read={[baptism]}
        labels={labels}
      />,
    );
    expect(names).toContain(`${labels.record}${colon}${heading}`);
    expect(names).toContain(`${baptism.name}${colon}${labels.alreadyRecorded}`);
    expect(names).toContain(`${labels.delete}${colon}${baptism.name}`);
  });

  it("are joined by its colon on a favorite and on the badges of the profile", () => {
    const favorite = {
      id: "f1",
      contentType: "PRAYER",
      kind: "prayers",
      title: TITLE,
      href: "/prayers/pray-daily",
      typeLabel: "",
      savedAt: "2026-12-07",
    };
    const labels = {
      filter: t("listFilter.favorites"),
      trigger: t("common.filter"),
      remove: t("common.remove"),
      cancel: t("common.cancel"),
      removeTitle: "",
      removeBody: "",
      removeFailed: "",
      signedOut: "",
      logInNewTab: "",
      counts: { other: "{count}" },
      locale,
      empty: "",
      emptyFilter: "",
    };
    expect(namesIn(<FavoritesBrowser items={[favorite]} labels={labels} />)).toContain(
      `${t("common.remove")}${colon}${TITLE}`,
    );
    const label = t("profile.tab.milestones");
    const badge = { id: "m1", title: "Taufe", templateSlug: "sacrament-baptism" };
    expect(namesIn(<ProfileBadgeStrip badges={[badge]} label={label} locale={locale} />)).toEqual([
      `${label}${colon}Taufe`,
    ]);
  });

  it("are joined by its colon on the button that opens a list's filters", () => {
    const names = namesIn(
      <PrayerLanguageProvider
        setup={{ readerLanguage: locale, names: {}, groupLabel: "", groupFor: "" }}
      >
        <FilterChips
          ariaLabel={t("listFilter.saints")}
          triggerLabel={t("common.filter")}
          activeKey="martyrs"
          resetKey="all"
          items={["all", "martyrs", "virgins", "popes", "bishops"].map((key) => ({
            key,
            label: key,
            href: `/saints?filter=${key}`,
          }))}
        />
      </PrayerLanguageProvider>,
    );
    expect(names).toContain(`${t("listFilter.saints")}${colon}martyrs`);
  });
});
