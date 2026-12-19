/**
 * Round 4, lane offline, round 2: the screens that still told the member to check the connection,
 * or that what waits goes "when you are online again", while the phone was online and only Via
 * Fidei was not answering. Each says the connection's words only while the phone is offline
 * (src/offline/network.ts offlineNow), and its own no-answer words otherwise, in all twelve
 * languages: Create account and the Agreement (the Terms could not be had), Log out of every
 * device, Support, Download for offline, what waits on this device (journals, goals, steps,
 * milestones, sacraments), and Pray along waiting for a line's audio.
 */
import { everywhereErrorText } from "@/account/messages";
import { ApiError } from "@/api/errors";
import { prayAlongWords } from "@/audio/words";
import type { GoalHere } from "@/goals/model";
import { actionFailure, savedWords as goalSavedWords } from "@/goals/words";
import { SUPPORTED_LOCALES, translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import type { JournalHere } from "@/journal/model";
import { deleteFailure, saveFailure, savedWords as journalSavedWords } from "@/journal/words";
import type { MilestoneHere } from "@/milestones/unsent";
import { removeFailure, savedWords as milestoneSavedWords, whyNotThere } from "@/milestones/words";
import { downloadFailure } from "@/offline/downloads";
import { presetOf } from "@/sacraments/received";
import { addedWords } from "@/sacraments/useSacramentWrites";
import { commonReason, pressReason, waitsText } from "@/waiting/words";

const en = ((key, vars) => translate("en", key, vars)) as Translate;
en.locale = "en";

/** Each language's words for the connection and for being offline (as its own sentences have them). */
const CONNECTION: Record<Locale, RegExp> = {
  en: /offline|internet|connection|online/i,
  de: /offline|Internet|Verbindung|online/i,
  es: /conexión|internet|sin conexión/i,
  fr: /hors ligne|internet|connexion|en ligne/i,
  it: /offline|internet|connessione|online/i,
  pt: /offline|internet|conexão/i,
  pl: /offline|połącz|internet|online/i,
  la: /conex|interret/i,
  tl: /offline|internet|koneksyon|online/i,
  vi: /ngoại tuyến|mạng|internet|kết nối/i,
  ko: /오프라인|인터넷|연결/,
  zh: /离线|网络|互联网|联网|连接/,
};

/** The new sentences (part v15r4offline), with the offline sentence each stands in for. */
const ONLINE_FOR: [MessageKey, MessageKey][] = [
  ["noAnswer.agreementUnreachable", "account.agreementUnreachable"],
  ["noAnswer.termsNotLoaded", "terms.notLoaded"],
  ["noAnswer.everywhere", "account.everywhere.noAnswer"],
  ["noAnswer.support", "site:support.error.offline"],
  ["noAnswer.downloadFailed", "downloads.failed"],
  ["noAnswer.waits.saved", "waits.saved"],
  ["noAnswer.waits.newPage", "waits.new.page"],
  ["noAnswer.waits.changePage", "waits.change.page"],
  ["noAnswer.waits.notKept", "waits.notKept"],
  ["prayAlong.waitingNoAnswer", "prayAlong.waitingNetwork"],
];

describe("the round-2 sentences, in every language", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: none says the phone is offline or needs the connection; each differs from its offline one",
    (locale) => {
      for (const [online, offline] of ONLINE_FOR) {
        // The pattern finds this language's own connection words (else it would prove nothing).
        expect([offline, CONNECTION[locale].test(translate(locale, offline))]).toEqual([
          offline,
          true,
        ]);
        const words = translate(locale, online, { title: "Memorare" });
        expect(words).not.toBe(online);
        expect(words.length).toBeGreaterThan(20);
        expect([online, CONNECTION[locale].test(words)]).toEqual([online, false]);
        expect(words).not.toBe(translate(locale, offline, { title: "Memorare" }));
        // All but Pray along's name Via Fidei, which is not answering.
        if (online !== "prayAlong.waitingNoAnswer") expect(words).toContain("Via Fidei");
        if (online === "noAnswer.downloadFailed") expect(words).toContain("Memorare");
        if (locale === "zh") expect(words).not.toContain("你");
      }
    },
  );

  it("Pray along's sentence begins as its no-answer sentence does, in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const first = (key: MessageKey) => translate(locale, key).split(/(?<=[.。])\s*/)[0];
      expect([locale, first("prayAlong.waitingNoAnswer")]).toEqual([
        locale,
        first("prayAlong.noAnswer"),
      ]);
    }
  });
});

const NOTHING_CHANGED =
  "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.";
const NEEDS_INTERNET =
  "This needs the internet, and no answer came back. Check your connection, then try again.";

describe("what waits on this device: the internet only while the phone is offline", () => {
  it("its page: 'once Via Fidei answers again' online, 'when you are online again' offline", () => {
    const fresh = { is: "new", why: null } as const;
    const changed = { is: "change", why: null } as const;
    expect(en(waitsText(fresh, false, false))).toBe(
      "This is only on this device so far. It goes to your account by itself once Via Fidei answers again.",
    );
    expect(en(waitsText(changed, false, false))).toBe(
      "Your changes are only on this device so far. They go to your account by themselves once Via Fidei answers again.",
    );
    expect(waitsText(fresh, false, true)).toBe("waits.new.page");
    expect(waitsText(changed, false, true)).toBe("waits.change.page");
    // What waits for its goal says so either way.
    expect(waitsText(fresh, true, false)).toBe("waits.afterGoal");
  });

  it("a press that changed nothing, on every page", () => {
    for (const offline of [false, true]) {
      const words = offline ? NEEDS_INTERNET : NOTHING_CHANGED;
      expect([offline, en(pressReason("offline", offline))]).toEqual([offline, words]);
      expect([offline, en(commonReason("offline", offline))]).toEqual([offline, words]);
      expect([offline, en(deleteFailure("offline", offline))]).toEqual([offline, words]);
      expect([offline, en(actionFailure("offline", offline))]).toEqual([offline, words]);
      expect([offline, en(removeFailure("offline", offline))]).toEqual([offline, words]);
      // Refusals of the website are no matter of the network.
      expect(pressReason("rate_limited", offline)).toBe("error.tooManyChanges");
    }
  });

  it("the phone cannot keep it either: 'until Via Fidei answers again' online", () => {
    expect(en(saveFailure("notKept", false))).toBe(
      "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until Via Fidei answers again, or free some space.",
    );
    expect(saveFailure("notKept", true)).toBe("waits.notKept");
    expect(whyNotThere("personal", "notKept", false)).toBe("noAnswer.waits.notKept");
    expect(whyNotThere("sacrament", "notKept", true)).toBe("waits.notKept");
  });

  it("saved here: journals, goals, steps, milestones and sacraments say where it goes", () => {
    const waits = { is: "new", why: null } as const;
    const journal = { id: "j1", title: "Gratitude", body: "", date: "2026-12-19", waits };
    const goal = { id: "g1", title: "Fast", checklist: [], waits } as unknown as GoalHere;
    const milestone = {
      id: "m1",
      tier: "sacrament",
      slug: "baptism",
      title: "Baptism",
      description: null,
      goalId: null,
      createdAt: "2026-12-01T08:00:00.000Z",
      waits,
    } as MilestoneHere;
    const online = "Saved on this device. It goes to your account once Via Fidei answers again.";
    const offline = "Saved on this device. It goes to your account when you are online again.";
    expect(journalSavedWords(en, journal as JournalHere, null, false)).toBe(online);
    expect(journalSavedWords(en, journal as JournalHere, null, true)).toBe(offline);
    expect(goalSavedWords(en, goal, false)).toBe(online);
    expect(goalSavedWords(en, goal, true)).toBe(offline);
    expect(milestoneSavedWords(en, milestone, false)).toBe(`Baptism. ${online}`);
    expect(milestoneSavedWords(en, milestone, true)).toBe(`Baptism. ${offline}`);
    const baptism = presetOf("BAPTISM")!;
    expect(addedWords(en, baptism, { waits }, false, false)).toBe(
      `Added to your sacraments: Baptism. ${online}`,
    );
    expect(addedWords(en, baptism, { waits }, false, true)).toBe(
      `Added to your sacraments: Baptism. ${offline}`,
    );
  });
});

describe("the other screens: the connection only while the phone is offline", () => {
  it("Log out of every device, sent and not answered", () => {
    const lost = new ApiError("offline", 0);
    expect(everywhereErrorText(en, lost, false)).toBe(
      "Via Fidei isn't answering right now, so your devices may still be logged in. Please try again in a little while.",
    );
    expect(everywhereErrorText(en, lost, true)).toBe(
      "No answer came back, so your devices may still be logged in. Check your connection, then try again.",
    );
  });

  it("Download for offline", () => {
    const lost = new ApiError("offline", 0);
    expect(downloadFailure(en, "Memorare", lost, false)).toBe(
      "Memorare could not be downloaded from Via Fidei right now. Please try again in a little while.",
    );
    expect(downloadFailure(en, "Memorare", lost, true)).toBe(
      "Memorare could not be downloaded. Check your connection and try again.",
    );
    // Too many at once is said alike.
    const busy = new ApiError("rate_limited", 429);
    expect(downloadFailure(en, "Memorare", busy, false)).toBe(
      downloadFailure(en, "Memorare", busy, true),
    );
  });

  it("Pray along, a line's audio that did not come while it prays", () => {
    const waiting = { state: "waiting", error: null } as const;
    expect(prayAlongWords(en, waiting, false)).toBe(
      "No answer came back for this prayer's audio. Praying along continues as soon as it comes.",
    );
    expect(prayAlongWords(en, waiting, true)).toBe(
      "The connection was lost. Praying along continues as soon as it is back.",
    );
    // Its other states are no matter of the network.
    const playing = { state: "playing", error: null } as const;
    expect(prayAlongWords(en, playing, false)).toBe(prayAlongWords(en, playing, true));
  });
});
