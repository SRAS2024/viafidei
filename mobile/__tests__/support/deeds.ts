/**
 * What a member does on a phone (./phones.ts), every word of it with their own name in it, and
 * what the app and their account then have of it.
 */
import type { App } from "./phones";
import type { Member } from "./website";

export const TODAY = "2026-12-12";
const AT = "2026-12-12T14:00:00.000Z";

const goalOf = (m: Member) => `goal${m.firstName.toLowerCase()}0000000000000000`;
const stepOf = (m: Member) => `step${m.firstName.toLowerCase()}0000000000000000`;

/** What the account of `m` has from before: two favorites, and a goal with one step. */
export function hasAccount(m: Member): Member {
  const name = m.firstName.toLowerCase();
  m.favorites = ["kept", "unwanted"].map((slug) => ({
    ...{ type: "prayer", slug: `${name}-${slug}`, savedAt: "2026-12-01T00:00:00.000Z" },
  }));
  m.words.add({
    ...{ id: goalOf(m), title: `${m.firstName}'s goal` },
    checklist: [{ id: stepOf(m), label: `${m.firstName}'s step`, isCompleted: false }],
  });
  return m;
}

/**
 * Words typed in the forms and not saved: the phone has them, the account does not. `what` stands
 * in each of them, to tell them from others.
 */
export function types(app: App, m: Member, what = ""): void {
  const { useJournals, useGoals, useMilestones, useSupport } = app;
  const [journal, milestone, goal, step, question] = typedBy(m, what) as [
    string,
    string,
    string,
    string,
    string,
  ];
  useJournals.getState().claim(m.id);
  useJournals.getState().setDraft("new", { title: journal, body: "", date: TODAY, failed: true });
  useGoals.getState().claim(m.id);
  useGoals.getState().setDraft("new", {
    ...{ fields: { title: goal }, id: null, completed: false, failed: true },
  });
  useGoals.getState().setStep(goalOf(m), { id: null, label: step });
  const slug = `personal-${what}${m.firstName}`.toLowerCase().replace(" ", "-");
  useMilestones.getState().claim(m.id);
  useMilestones.getState().setDraft({ slug, title: milestone, description: "" });
  useSupport.getState().write(m.id, { subject: question, message: "Well?" });
}

/** The same words, as `shows` lists them. */
export const typedBy = (m: Member, what = ""): string[] =>
  ["journal", "milestone", "new goal", "new step", "question"].map(
    (w) => `${m.firstName}'s ${what}${w}`,
  );

/** What is in these forms has been saved, or let go: there is room for other words. */
export function clears(app: App, m: Member): void {
  app.useJournals.getState().setDraft("new", null);
  app.useGoals.getState().setDraft("new", null);
  app.useGoals.getState().setStep(goalOf(m), null);
  app.useMilestones.getState().setDraft(null);
  app.useSupport.getState().write(m.id, { subject: "", message: "" });
}

/** Everything that follows a member's account, one change of each. */
export function changes(app: App, m: Member, church: "maronite" | "coptic" = "maronite"): void {
  const name = m.firstName.toLowerCase();
  app.useGoals.getState().claim(m.id);
  app.useGoals.getState().tick({ ...{ goalId: goalOf(m), stepId: stepOf(m), isCompleted: true } });
  app.useSavedReadings
    .getState()
    .save(
      { date: TODAY, church, mass: null, variant: null, title: `${m.firstName}'s reading` },
      m.id,
    );
  app.useFavorites.getState().toggle({
    ...{ id: `i-prayer-${name}-new`, type: "prayer", slug: `${name}-new`, title: `${name}-new` },
  });
  app.useFavorites.getState().remove("prayer", `${name}-unwanted`);
  app.useSettings.getState().setVoice("male");
  app.useSettings.getState().setPrayerLanguage("la");
  app.useSettings.getState().setChurch(church);
  app.usePrayerDays.getState().record(m.id, {
    ...{ today: TODAY, days: [TODAY], evidence: `done:${name}`, zone: "America/New_York" },
  });
}

/** What is only ever on the phone: a reminder, what rang, what was prayed, a search. */
export function lives(app: App, m: Member): void {
  const name = m.firstName.toLowerCase();
  app.useReminders.getState().save({
    ...{ id: `r-${name}`, kind: "prayer", enabled: true, hour: 20, minute: 30 },
    ...{ repeat: { kind: "daily" } },
    prayer: { type: "prayer", slug: `${name}-evening`, title: `${m.firstName}'s evening prayer` },
  });
  app.useInbox.getState().add({
    ...{ id: `r-${name}@2026-12-11`, kind: "prayer", title: `${m.firstName}'s bell` },
    ...{ url: `/prayers/${name}-evening`, firedAt: AT },
  });
  app.useCompletions.getState().complete(`r-${name}`, TODAY, new Date(AT));
  app.useLists.getState().set("prayers", { q: `${m.firstName}'s search` });
}

/** All of it. */
export function does(app: App, m: Member, church?: "maronite" | "coptic"): void {
  types(app, m);
  changes(app, m, church);
  lives(app, m);
}

const texts = (list: readonly (string | undefined)[]) =>
  list.filter((t): t is string => Boolean(t)).sort();

/** What the app has, as its pages would show it. */
export function shows(app: App) {
  const goals = app.useGoals.getState();
  const { voice, prayerLanguage, church } = app.useSettings.getState();
  return {
    typed: texts([
      ...Object.values(app.useJournals.getState().drafts).map((d) => d.title),
      ...Object.values(goals.drafts).map((d) => d.fields.title),
      ...Object.values(goals.steps).map((s) => s.label),
      app.useMilestones.getState().draft?.title,
      app.useSupport.getState().typed.subject,
    ]),
    readings: texts(app.useSavedReadings.getState().items.map((r) => r.title)),
    favorites: texts(app.useFavorites.getState().items.map((f) => f.slug)),
    days: app.usePrayerDays.getState().days,
    settings: { voice, prayerLanguage, church },
    reminders: texts(app.useReminders.getState().items.map((r) => r.prayer?.title)),
    bell: texts(app.useInbox.getState().entries.map((e) => e.title)),
    prayed: texts(app.useCompletions.getState().items.map((c) => c.id)),
  };
}

/** What the app has of nobody's. */
export const NOTHING: ReturnType<typeof shows> = {
  ...{ typed: [], readings: [], favorites: [], days: [], reminders: [], bell: [], prayed: [] },
  settings: { voice: "female", prayerLanguage: null, church: "roman" },
};

/** What the app has of `m` once they are in, after `does`. */
export function allOf(
  m: Member,
  church: "maronite" | "coptic" = "maronite",
): ReturnType<typeof shows> {
  const [name, Name] = [m.firstName.toLowerCase(), m.firstName];
  return {
    typed: typedBy(m),
    readings: [`${Name}'s reading`],
    favorites: [`${name}-kept`, `${name}-new`],
    days: [TODAY],
    settings: { voice: "male", prayerLanguage: "la", church },
    reminders: [`${Name}'s evening prayer`],
    bell: [`${Name}'s bell`],
    prayed: [`r-${name}`],
  };
}

/** What the account of `m` has of what follows it. */
export function accountOf(m: Member) {
  const { audioVoice, prayerLanguage, church } = m.settings;
  return {
    favorites: texts(m.hearts()),
    readings: texts(m.readings.map((r) => r.title)),
    days: m.days,
    settings: { voice: audioVoice, prayerLanguage, church },
    ticked: m.words.rows.flatMap((g) => g.checklist).filter((s) => s.isCompleted).length,
  };
}

/** The account of `m` once everything of `does` that follows it has been sent, once. */
export function accountWithAll(m: Member, church: "maronite" | "coptic" = "maronite") {
  const { readings, favorites, days, settings } = allOf(m, church);
  return { favorites, readings, days, settings, ticked: 1 };
}

/** The account of `m` as `hasAccount` made it. */
export function accountAtFirst(m: Member) {
  const name = m.firstName.toLowerCase();
  return {
    ...{ favorites: [`${name}-kept`, `${name}-unwanted`], readings: [], days: [], ticked: 0 },
    settings: { voice: "female", prayerLanguage: null, church: null },
  };
}
