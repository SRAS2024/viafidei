/** 1.4: why something is not here, and how a prayer goes on, in the words of every language. */
import { ApiError, problemIn, type Problem } from "@/api/errors";
import type { PlayerState } from "@/audio";
import { prayAlongWords } from "@/audio/words";
import { problemWords } from "@/components/LoadProblem";
import { SUPPORTED_LOCALES, translate, translatorFor, type Translate } from "@/i18n";
import { nearProblemWords, nearWords, type NearProblem } from "@/parish/near";
import { failureTitle } from "@/screens/ItemScreen";

const PROBLEMS: Problem[] = ["offline", "busy", "soon", "server"];
const NEAR: NearProblem[] = ["denied", "denied-final", "unplaced", "offline", "busy", "failed"];
const en = (key: Parameters<typeof translate>[1]) => translate("en", key);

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
  expect(problemWords(t, "offline")).toBe(en("offline.nothingSaved"));
  expect(problemWords(t, "offline", { saved: true })).toBe(en("offline.showingSaved"));
  expect(problemWords(t, "server")).toBe(en("error.notLoaded"));
  expect(problemWords(t, "server", { server: "Only this part." })).toBe("Only this part.");
  expect(problemWords(t, "server", { saved: true, server: "Only this part." })).toBe(
    en("error.notUpdated"),
  );
  expect(problemWords(t, "busy", { saved: true })).toBe(en("site:auth.error.rateLimited"));
});

it("an item's page that could not be opened is named by why", () => {
  expect(failureTitle("offline")).toBe("offline.title");
  expect(failureTitle("not_found")).toBe("notFound.title");
  expect(failureTitle("withdrawn")).toBe("error.withdrawn");
  expect(failureTitle("rate_limited")).toBe("error.title");
  expect(failureTitle("server_error")).toBe("error.title");
});

it("the parishes near the phone: how many, and how far it had to look", () => {
  const t = translatorFor("en");
  const page = (n: number, widened = false) =>
    ({ items: Array(n).fill({}), total: n, radiusKm: widened ? 300 : 80, widened }) as never;
  expect(nearWords(t, page(1), false)).toBe("1 parish near you.");
  expect(nearWords(t, page(3), false)).toBe("3 parishes near you.");
  expect(nearWords(t, page(0), false)).toBe(en("parish.nearNone"));
  expect(nearWords(t, page(2, true), false)).toMatch(/^2 parishes near you\. .*300/);
  expect(nearWords(t, page(2, true), true)).toMatch(/^2 parishes near you\. .*190/);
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
      told((t) => problemWords(t, problem));
      told((t) => problemWords(t, problem, { saved: true }));
    }
    for (const problem of NEAR) told((t) => nearProblemWords(t, problem));
    for (const n of [0, 1, 2, 5, 22]) {
      told((t) =>
        nearWords(t, { items: Array(n).fill({}), radiusKm: null, widened: true } as never, false),
      );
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
    for (const error of ["missing", "unavailable", "offline", "busy", "failed"] as const) {
      told((t) => prayAlongWords(t, { state: "error", error }));
    }
    expect(prayAlongWords(translatorFor(locale), { state: "idle", error: null })).toBe("");
  });
});
