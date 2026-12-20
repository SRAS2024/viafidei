/** 1.4: why something is not here, and how a prayer goes on, in the words of every language. */
import { ApiError, problemIn, type Problem } from "@/api/errors";
import type { PlayerState } from "@/audio";
import { prayAlongWords } from "@/audio/words";
import { problemWords } from "@/components/LoadProblem";
import { SUPPORTED_LOCALES, translate, translatorFor, type Translate } from "@/i18n";
import { nearLine, nearProblemWords, type NearList, type NearProblem } from "@/parish/near";
import { failureTitle } from "@/screens/ItemScreen";

const PROBLEMS: Problem[] = ["offline", "busy", "soon", "server"];
const NEAR: NearProblem[] = ["denied", "denied-final", "unplaced", "offline", "busy", "failed"];
const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
/** A list of `n` parishes; `total`: how many there are, null when nobody knows. */
const near = (n: number, rest: Partial<NearList> = {}): NearList => ({
  ...{ items: Array(n).fill({}), total: n, hasMore: false, next: n, radiusKm: 80, widened: false },
  ...rest,
});

it("the problem behind a failure: the phone's, too many requests, the website's, or none", () => {
  const behind = (code: ApiError["code"], status: number) => problemIn(new ApiError(code, status));
  expect(behind("offline", 0)).toBe("offline");
  expect(behind("rate_limited", 429)).toBe("busy");
  expect(problemIn(new ApiError("rate_limited", 429, { retryAfter: 30 }))).toBe("soon");
  expect(behind("server_error", 500)).toBe("server");
  expect(behind("server_error", 503)).toBe("server");
  // The website answered: there is nothing of the kind.
  expect(behind("not_found", 404)).toBeNull();
  expect(behind("withdrawn", 410)).toBeNull();
});

it("says whether what is shown is the phone's copy, and a part's own words for the website's trouble", () => {
  const t = translatorFor("en");
  const offline = true;
  expect(problemWords(t, "offline", { offline })).toBe(en("offline.nothingSaved"));
  expect(problemWords(t, "offline", { saved: true, offline })).toBe(en("offline.showingSaved"));
  expect(problemWords(t, "server", { offline })).toBe(en("error.notLoaded"));
  expect(problemWords(t, "server", { server: "Only this part.", offline })).toBe("Only this part.");
  expect(problemWords(t, "server", { saved: true, server: "Only this part.", offline })).toBe(
    en("error.notUpdated"),
  );
  expect(problemWords(t, "busy", { saved: true, offline })).toBe(en("site:auth.error.rateLimited"));
});

it("no answer while the phone is online: Via Fidei is not answering, never the offline words (round 4)", () => {
  const t = translatorFor("en");
  const offline = false;
  expect(problemWords(t, "offline", { offline })).toBe(
    "Via Fidei isn't answering right now, and this hasn't been saved on this device yet.",
  );
  expect(problemWords(t, "offline", { saved: true, offline })).toBe(
    "Via Fidei isn't answering right now. Showing what was saved on this device.",
  );
  // The website's own trouble is told as before, whatever the network.
  expect(problemWords(t, "server", { offline })).toBe(en("error.notLoaded"));
  expect(problemWords(t, "busy", { saved: true, offline })).toBe(en("site:auth.error.rateLimited"));
});

it("an item's page that could not be opened is named by why", () => {
  expect(failureTitle("offline")).toBe("offline.title");
  expect(failureTitle("not_found")).toBe("notFound.title");
  expect(failureTitle("withdrawn")).toBe("error.title");
  expect(failureTitle("rate_limited")).toBe("error.title");
  expect(failureTitle("server_error")).toBe("error.title");
});

it("the parishes near the phone: how many, and how far it had to look", () => {
  const t = translatorFor("en");
  const further = { radiusKm: 300, widened: true };
  expect(nearLine(t, near(1), false)).toBe("1 parish near you.");
  expect(nearLine(t, near(3), false)).toBe("3 parishes near you.");
  expect(nearLine(t, near(0), false)).toBe(en("parish.nearNone"));
  expect(nearLine(t, near(2, further), false)).toMatch(/^2 parishes near you\. .*300/);
  expect(nearLine(t, near(2, further), true)).toMatch(/^2 parishes near you\. .*190/);
});

describe.each(SUPPORTED_LOCALES)("in %s", (locale) => {
  const told = (words: (t: Translate) => string) => {
    const text = words(translatorFor(locale));
    expect(text).toMatch(/\S/);
    expect(text).not.toMatch(/[{}]/);
    if (locale !== "en") expect(text).not.toBe(words(translatorFor("en")));
  };

  it("every problem is told", () => {
    for (const problem of PROBLEMS) {
      for (const offline of [true, false]) {
        told((t) => problemWords(t, problem, { offline }));
        told((t) => problemWords(t, problem, { saved: true, offline }));
      }
    }
    for (const problem of NEAR) told((t) => nearProblemWords(t, problem));
    for (const n of [0, 1, 2, 5, 22]) {
      told((t) => nearLine(t, near(n, { total: null, radiusKm: null, widened: true }), false));
    }
  });

  it("how a prayer goes on is told", () => {
    const states: PlayerState[] = [
      "preparing",
      "playing",
      "paused",
      "waiting",
      "finished",
      "stopped",
    ];
    for (const state of states) told((t) => prayAlongWords(t, { state, error: null }));
    told((t) => prayAlongWords(t, { state: "preparing", error: null, busy: true }));
    for (const error of [
      "missing",
      "unavailable",
      "offline",
      "noAnswer",
      "busy",
      "failed",
    ] as const) {
      told((t) => prayAlongWords(t, { state: "error", error }));
    }
    // 1.5 polish: online and no answer is never told in the offline words.
    const t = translatorFor(locale);
    expect(prayAlongWords(t, { state: "error", error: "noAnswer" })).not.toBe(
      prayAlongWords(t, { state: "error", error: "offline" }),
    );
    expect(prayAlongWords(translatorFor(locale), { state: "idle", error: null })).toBe("");
  });
});
