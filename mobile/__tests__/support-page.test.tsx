/**
 * Support inside the app (docs/api-v1.md §7.13), as a member writes to it: the request goes as the
 * member, also when the server has ended their login meanwhile, once however often Send request is
 * pressed, and they are told its number. What they write is theirs until the website has it: it
 * stays on the phone through every page, launch and lost answer, and a request sent again after a
 * lost answer says which one it is. What each answer means, and what may be sent: support.test.ts.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";

import { handOver } from "@/account";
import { aFormIsOpen } from "@/account/lastWords";
import * as member from "@/account/useMember";
import type { FetchLike } from "@/api/client";
import { ApiError } from "@/api/errors";
import { signedInForTests } from "@/onboarding/gate";
import { forgetParishWeb, noteFailure } from "@/parish/web/memory";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { forgetSupport, useSupport } from "@/store/support";
import { sendSupport } from "@/support/send";

import { landedOn, listen, openAt, press, pressOf, quiet, said, settle, type } from "./support/app";
import { internet } from "./support/network";
import { stands } from "./support/reader";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

const mockToken = jest.fn<Promise<string | null>, []>();
const mockFetch = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>();
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  const { ApiClient } = jest.requireActual<typeof import("../src/api/client")>("../src/api/client");
  // The form goes through the app's own client; nothing else here reaches the website.
  const client = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    fetch: (url, init) => mockFetch(url, init),
    getAccessToken: () => mockToken(),
  });
  const offline = async () => {
    throw new Err("offline", 0);
  };
  return {
    apiBase: async () => "https://etviafidei.com/api/v1",
    getApiClient: () => ({
      cached: async () => null,
      get: offline,
      store: async () => undefined,
      submit: (path: string, body: unknown) => client.submit(path, body),
    }),
    getAccountApi: () => ({ agreement: async () => null, me: async () => null }),
    getSession: () => ({ signedIn: async () => false, accessToken: () => mockToken() }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(30_000);

type Sent = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
let sent: Sent[];
let answer: (sent: Sent) => Promise<{ status: number; body: unknown }>;
const FILED = { status: 201, body: { ok: true, outcome: "filed", number: 41 } };
const noLine = async (): Promise<never> => {
  throw new TypeError("Network request failed");
};
/** No answer while the phone is online (round 4, round 2): Via Fidei is not answering. */
const NO_ANSWER =
  "Via Fidei isn't answering right now, so your request could not be sent. Please try again in a little while. Your message is still here.";
/** No answer while the phone is offline: the connection's words, only then. */
const OFFLINE =
  "Your request could not be sent. Please check your internet connection and try again. Your message is still here.";
const BACK = "What you wrote is back, as you left it.";
const THANKS =
  "Thank you. Your request has reached our support team. We will reply by email. Your request number is 41.";
const ID = /^[A-Za-z0-9_-]{16,64}$/;
const ids = () => sent.map((s) => s.body.clientId);

beforeEach(async () => {
  sent = [];
  answer = async () => FILED;
  mockToken.mockReset().mockResolvedValue("access-1");
  mockFetch.mockReset().mockImplementation(async (url, init) => {
    const request = {
      url,
      headers: init!.headers as Record<string, string>,
      body: JSON.parse(String(init!.body)) as Record<string, unknown>,
    };
    sent.push(request);
    const { status, body } = await answer(request);
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  listen();
  await act(async () => {
    forgetSupport();
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

const subject = () => screen.getByTestId("support-subject");
const message = () => screen.getByTestId("support-message");
/** What the field says with its name, and the line under it: the same words, or none. */
function wrong(field: "subject" | "message"): string | null {
  const name = field === "subject" ? "Subject" : "Message";
  const said = screen.getByTestId(`support-${field}`).props.accessibilityLabel as string;
  const line = screen.queryByTestId(`support-${field}-error`, { includeHiddenElements: true });
  if (!line) {
    expect(said).toBe(name);
    return null;
  }
  const words = said.slice(`${name}, `.length);
  expect(line).toHaveTextContent(words);
  return words;
}
const thanked = () => screen.getByTestId("support-done").props.accessibilityLabel as string;

async function writeARequest() {
  await openAt("/support");
  await type("support-subject", " The bells ");
  await type("support-message", " They ring at night. ");
  quiet();
}
async function send() {
  await press("support-submit");
  await settle();
}

it("a member is asked for no name or address: the page says where they come from", async () => {
  await openAt("/support");
  expect(screen.queryByTestId("support-name")).toBeNull();
  expect(screen.queryByTestId("support-email")).toBeNull();
  expect(screen.getByText("Your name and email address come from your account.")).toBeTruthy();
});

it.each<[string, string | null | ApiError, string | undefined]>([
  ["their login works", "access-1", "Bearer access-1"],
  ["their login has ended", null, undefined],
  ["their login could not be renewed", new ApiError("offline", 0), undefined],
])("%s: it arrives, with the account's name and address", async (_how, token, bearer) => {
  if (token instanceof ApiError) mockToken.mockRejectedValue(token);
  else mockToken.mockResolvedValue(token);
  await writeARequest();
  await send();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.url).toBe("https://etviafidei.com/api/v1/support");
  expect(sent[0]!.headers.Authorization).toBe(bearer);
  expect(sent[0]!.body).toEqual({
    name: "Emma Dawson",
    email: "emma.dawson@example.com",
    subject: "The bells",
    message: "They ring at night.",
    locale: "en",
    channel: "ios",
    clientId: expect.stringMatching(ID),
  });
  expect(screen.getByTestId("support-done")).toBeTruthy();
});

it("while it is open, words that wait on the member's shelf do not come in", async () => {
  await openAt("/support");
  expect(aFormIsOpen()).toBe(true);
  await act(async () => router.back());
  await settle();
  expect(aFormIsOpen()).toBe(false);
});

it("a name left empty: the email address stands for it, as on Profile", async () => {
  await act(async () =>
    signedInForTests({
      id: "u1",
      email: "emma.dawson@example.com",
      firstName: "",
      lastName: "",
      emailVerified: true,
    }),
  );
  await writeARequest();
  await send();
  expect(sent[0]!.body.name).toBe("emma.dawson@example.com");
});

it.each([
  ["a number", 41],
  ["text, as servers from before 1.4 send it", "41"],
])("the request's number as %s is read out and written", async (_how, number) => {
  answer = async () => ({ status: 201, body: { ok: true, outcome: "filed", number } });
  await writeARequest();
  await send();
  expect(said()).toEqual(["Sending your request…"]);
  // The screen reader is put on the words that took the form's place, and reads them.
  expect(landedOn()).toBe("support-done");
  expect(thanked()).toBe(THANKS);
  expect(screen.getByText("Your request number is 41.")).toBeTruthy();
});

it("pressed twice before the page draws again, one request is sent", async () => {
  await writeARequest();
  const submit = pressOf(screen.getByTestId("support-submit"));
  await act(async () => {
    submit();
    submit();
  });
  await settle();
  expect(sent).toHaveLength(1);
});

it("not sent: said once, written by the button, every word still here; again, it is the same request", async () => {
  answer = noLine;
  await writeARequest();
  await send();
  expect(said()).toEqual(["Sending your request…", NO_ANSWER]);
  expect(screen.getByTestId("support-error")).toHaveTextContent(NO_ANSWER);
  expect(message()).toHaveDisplayValue(" They ring at night. ");
  expect(subject()).toHaveDisplayValue(" The bells ");
  answer = async () => FILED;
  await send();
  expect(sent).toHaveLength(2);
  // The website knows the two for one: a request whose answer was lost is filed once.
  expect(ids()[0]).toMatch(ID);
  expect(ids()[1]).toBe(ids()[0]);
  expect(screen.getByTestId("support-done")).toBeTruthy();
});

it("not sent while the phone is offline: only then the connection's words; online, Via Fidei is not answering (round 4, round 2)", async () => {
  answer = noLine;
  await writeARequest();
  await internet(false);
  await settle(3000);
  quiet();
  await send();
  expect(screen.getByTestId("support-error")).toHaveTextContent(OFFLINE);
  expect(said()).toContain(OFFLINE);
  expect(said()).not.toContain(NO_ANSWER);
  // Online again, the website still silent: never "check your internet connection".
  await internet(true);
  await settle(3000);
  quiet();
  await send();
  expect(screen.getByTestId("support-error")).toHaveTextContent(NO_ANSWER);
  expect(said()).toEqual(["Sending your request…", NO_ANSWER]);
  expect(message()).toHaveDisplayValue(" They ring at night. ");
});

it("an answer that never comes: the form is free again after its time, and says so", async () => {
  mockFetch.mockImplementation(() => new Promise<never>(() => undefined));
  await writeARequest();
  await press("support-submit");
  await settle(10_000);
  expect(screen.getByTestId("support-submit")).toBeDisabled();
  expect(message().props.editable).toBe(false);
  await settle(10_000);
  expect(screen.getByTestId("support-error")).toHaveTextContent(NO_ANSWER);
  expect(screen.getByTestId("support-submit")).toBeEnabled();
  expect(message().props.editable).toBe(true);
  expect(message()).toHaveDisplayValue(" They ring at night. ");
});

it("words changed after a lost answer, or written after one that came, are another request", async () => {
  answer = noLine;
  await writeARequest();
  await send();
  await type("support-message", "They ring at noon.");
  await send();
  answer = async () => FILED;
  await send();
  await press("support-another");
  await settle();
  await type("support-subject", "The bells");
  await type("support-message", "They ring at noon.");
  await send();
  const [first, second, third, fourth] = ids();
  expect(second).not.toBe(first);
  expect(third).toBe(second);
  expect(fourth).not.toBe(third);
  expect(fourth).toMatch(ID);
});

it.each([
  [429, { ok: false, outcome: "rate" }, /Several requests have been sent from here/],
  [429, { ok: false, outcome: "busy" }, /No more requests can be sent through this page today/],
  [503, { ok: false, outcome: "server" }, /Please try again in a few minutes/],
])("refused with %i: said once and written, and the words stay", async (status, body, words) => {
  answer = async () => ({ status, body });
  await writeARequest();
  await send();
  expect(said()).toEqual(["Sending your request…", expect.stringMatching(words)]);
  expect(screen.getByTestId("support-error")).toHaveTextContent(words);
  expect(message()).toHaveDisplayValue(" They ring at night. ");
  expect(useSupport.getState().typed.subject).toBe(" The bells ");
});

describe("a request that cannot be sent as it is", () => {
  it("nothing written: the cursor goes to the first field, which says what is wrong", async () => {
    await openAt("/support");
    quiet();
    await send();
    expect(sent).toHaveLength(0);
    expect(landedOn()).toBe("support-subject");
    expect(wrong("subject")).toBe("Please type a subject.");
    expect(wrong("message")).toBe("Please type your message, at least two characters long.");
    // The field says it with its name: nothing is read twice.
    expect(said()).toEqual([]);
    await type("support-subject", "The bells");
    expect(wrong("subject")).toBeNull();
  });

  it("too long: not one letter is cut, the field tells its length, and nothing is sent", async () => {
    const long = "a".repeat(5012);
    await openAt("/support");
    expect(message().props.maxLength).toBeUndefined();
    expect(subject().props.maxLength).toBeUndefined();
    await type("support-subject", "The bells");
    await type("support-message", long);
    quiet();
    await send();
    expect(sent).toHaveLength(0);
    expect(message()).toHaveDisplayValue(long);
    expect(wrong("message")).toMatch(/^This is 5,?012 characters long and the limit is 5,?000\./);
    expect(landedOn()).toBe("support-message");
    await type("support-message", long.slice(12));
    expect(wrong("message")).toBeNull();
    await send();
    expect((sent[0]!.body.message as string).length).toBe(5000);
  });

  it("the website finds a field wrong: the field says so and has the cursor", async () => {
    answer = async () => ({
      status: 400,
      body: { ok: false, outcome: "invalid", field: "subject" },
    });
    await writeARequest();
    await send();
    expect(wrong("subject")).toBe("Please type a subject.");
    expect(landedOn()).toBe("support-subject");
    expect(screen.queryByTestId("support-error")).toBeNull();
    await type("support-subject", "The bells of the church");
    expect(wrong("subject")).toBeNull();
  });

  it("it finds the account's own address wrong: there is no field for that here", async () => {
    answer = async () => ({ status: 400, body: { ok: false, outcome: "invalid", field: "email" } });
    await writeARequest();
    await send();
    expect(screen.getByTestId("support-error")).toHaveTextContent(
      "Your request could not be sent. Please try again in a few minutes.",
    );
  });
});

describe("what is written stays on the phone", () => {
  /** Support closed, and opened again. */
  async function reopen() {
    await act(async () => router.back());
    await settle();
    expect(screen.queryByTestId("support-message")).toBeNull();
    quiet();
    await act(async () => router.navigate("/support"));
    await settle();
  }

  it("the page left without sending: the words are back, and it says so", async () => {
    await writeARequest();
    await reopen();
    expect(subject()).toHaveDisplayValue(" The bells ");
    expect(message()).toHaveDisplayValue(" They ring at night. ");
    expect(screen.getByTestId("support-draft")).toHaveTextContent(BACK, { exact: false });
    await settle();
    expect(said()).toContain(BACK);
  });

  it("the app stopped and started: the phone has them", async () => {
    await writeARequest();
    await settle();
    const kept = await AsyncStorage.getItem("viafidei-support");
    expect(JSON.parse(kept!).state).toMatchObject({
      owner: "test-member",
      typed: { subject: " The bells ", message: " They ring at night. " },
    });
    // What the next launch reads.
    await act(async () => {
      useSupport.setState({ owner: null, typed: { ...useSupport.getState().typed, subject: "" } });
      await AsyncStorage.setItem("viafidei-support", kept!);
      await useSupport.persist.rehydrate();
    });
    await reopen();
    expect(subject()).toHaveDisplayValue(" The bells ");
    expect(message()).toHaveDisplayValue(" They ring at night. ");
  });

  it("the id of a request without an answer is kept with them", async () => {
    answer = noLine;
    await writeARequest();
    await send();
    await reopen();
    answer = async () => FILED;
    await send();
    expect(ids()[1]).toBe(ids()[0]);
  });

  it("Discard draft empties the form, and the words do not come back", async () => {
    await writeARequest();
    await reopen();
    await press("support-discard");
    await settle();
    expect(subject()).toHaveDisplayValue("");
    expect(message()).toHaveDisplayValue("");
    expect(screen.queryByTestId("support-draft")).toBeNull();
    expect(said()).toContain("Draft discarded.");
    await reopen();
    expect(message()).toHaveDisplayValue("");
    expect(screen.queryByTestId("support-draft")).toBeNull();
  });

  it.each<[string, () => Promise<{ status: number; body: unknown }>, string]>([
    ["sent", async () => FILED, THANKS],
    ["not sent", noLine, NO_ANSWER],
    [
      "refused for one field",
      async () => ({ status: 400, body: { ok: false, outcome: "invalid", field: "subject" } }),
      "Please type a subject.",
    ],
  ])("%s just as the page is left: heard whole, over the page that comes", async (...row) => {
    const [, outcome, words] = row;
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    answer = () => gate.then(outcome);
    await writeARequest();
    await press("support-submit");
    await settle();
    quiet();
    await act(async () => {
      router.back();
      go();
    });
    await settle();
    await settle();
    expect(said()).toEqual([words]);
    expect(landedOn()).toBeDefined();
  });

  it("sent, they are gone, also when the page was left while they were on their way", async () => {
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    answer = async () => {
      await gate;
      return FILED;
    };
    await writeARequest();
    await press("support-submit");
    quiet();
    await act(async () => router.back());
    await settle();
    quiet();
    await act(async () => go());
    await settle();
    // The page that has come meanwhile keeps the screen reader: the thanks are said over it.
    expect(said()).toEqual([THANKS]);
    expect(landedOn()).toBeUndefined();
    await act(async () => router.navigate("/support"));
    await settle();
    expect(subject()).toHaveDisplayValue("");
    expect(message()).toHaveDisplayValue("");
    expect(screen.queryByTestId("support-draft")).toBeNull();
  });

  it("begun before they logged in: it is in the member's form, and goes in their name", async () => {
    await act(async () => {
      useAccount.setState({ user: null, previous: { id: "u2", favorites: [], parishId: null } });
      useSupport.getState().write(null, {
        ...{ name: "Emma", email: "emma@example.com" },
        ...{ subject: "The bells", message: "They ring at night." },
      });
      await handOver("test-member");
      signedInForTests();
    });
    await openAt("/support");
    expect(subject()).toHaveDisplayValue("The bells");
    expect(message()).toHaveDisplayValue("They ring at night.");
    expect(said()).toContain(BACK);
    await send();
    expect(sent[0]!.body).toMatchObject({
      ...{ name: "Emma Dawson", email: "emma.dawson@example.com" },
      ...{ subject: "The bells", message: "They ring at night." },
    });
  });

  it("another member finds none of them", async () => {
    await writeARequest();
    await act(async () =>
      signedInForTests({
        id: "u2",
        email: "marcus.bryan@example.com",
        firstName: "Marcus",
        lastName: "Bryan",
        emailVerified: true,
      }),
    );
    await settle();
    await reopen();
    expect(subject()).toHaveDisplayValue("");
    expect(message()).toHaveDisplayValue("");
    expect(screen.queryByTestId("support-draft")).toBeNull();
  });
});

it("Send another request: an empty form, with the cursor in its first field", async () => {
  await writeARequest();
  await send();
  quiet();
  await press("support-another");
  await settle();
  expect(landedOn()).toBe("support-subject");
  expect(subject()).toHaveDisplayValue("");
  expect(message()).toHaveDisplayValue("");
  expect(wrong("subject")).toBeNull();
  expect(wrong("message")).toBeNull();
  expect(screen.queryByTestId("support-draft")).toBeNull();
});

it("the return key of the subject goes on to the message", async () => {
  await openAt("/support");
  expect(subject().props).toMatchObject({ returnKeyType: "next", submitBehavior: "submit" });
  await fireEvent(subject(), "submitEditing");
  expect(message().props.multiline).toBe(true);
});

it("the login ends while it is on its way: the page stays a member's until the landing is there", async () => {
  let go!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  answer = async () => {
    await gate;
    return FILED;
  };
  await writeARequest();
  await press("support-submit");
  await act(async () => useAccount.setState({ user: null }));
  expect(screen.queryByTestId("support-name")).toBeNull();
  await act(async () => go());
  await settle();
  expect(said().at(-1)).toMatch(/Your request has reached our support team/);
  // The landing is drawn, and then it is named.
  for (let i = 0; i < 5; i++) await settle();
  expect(landedOn()).toBe("landing-heading");
});

describe("1.5: the times My Parish's website could not be shown", () => {
  const PARISH = {
    id: "cmparishbt",
    slug: "blessed-trinity",
    title: "Blessed Trinity Catholic Church",
    designationLabel: "Parish",
    place: "Jacksonville, Florida",
    country: "United States",
    url: "https://etviafidei.com/parishes/blessed-trinity",
  };
  const WORDS =
    "Also send the times your parish's website could not be shown in the app, with the website's address, so our support team can see why.";
  const LINE = /^\[parish-web\] \d{4}-\d\d-\d\dT\d\d:\d\dZ btccjax\.org unreachable: HTTP 503$/;
  const box = () => screen.getByTestId("support-parish-times");
  const noted = (why = "HTTP 503") =>
    noteFailure(PARISH.id, { host: "btccjax.org", kind: "unreachable", why }, Date.now() - 60_000);
  /** The member's words, and under them the lines the app added. */
  const parts = (n: number) => String(sent[n]!.body.message).split("\n\n");

  beforeEach(async () => {
    await act(async () => {
      forgetParishWeb();
      useSettings.setState({ myParish: PARISH });
    });
  });
  afterEach(async () => {
    await act(async () => useSettings.setState({ myParish: null }));
  });

  it("none noted: no box, and the message goes as written", async () => {
    await writeARequest();
    expect(screen.queryByTestId("support-parish-times")).toBeNull();
    await send();
    expect(sent[0]!.body.message).toBe("They ring at night.");
  });

  it("noted: a box, unticked as it comes, that says what it sends; ticked, the times go under the message, and only there", async () => {
    noted();
    await writeARequest();
    expect(box().props.accessibilityLabel).toBe(WORDS);
    expect(box().props.accessibilityRole).toBe("none");
    // 1.5 review (PARISH-3): nothing of it goes unless the member ticks it.
    expect(stands(box())).toMatchObject({ checked: false });
    // Under the message, before what is said of privacy and Send request.
    const ids = screen
      .getAllByTestId(/^support-(message|parish-times|privacy|submit)$/)
      .map((e) => e.props.testID as string);
    expect(ids).toEqual([
      "support-message",
      "support-parish-times",
      "support-privacy",
      "support-submit",
    ]);
    await press("support-parish-times");
    expect(stands(box())).toMatchObject({ checked: true });
    answer = noLine;
    await send();
    const [words, lines] = parts(0);
    expect(words).toBe("They ring at night.");
    expect(lines).toMatch(LINE);
    // What the phone keeps of the request is the member's own words.
    expect(useSupport.getState().sent?.words.message).toBe("They ring at night.");
    // Sent again after a lost answer: the same request, with the same lines.
    noted("probe: no answer");
    answer = async () => FILED;
    await send();
    expect(sent[1]!.body.message).toBe(sent[0]!.body.message);
    expect(sent[1]!.body.clientId).toBe(sent[0]!.body.clientId);
  });

  it("left as it comes, or ticked and unticked again: nothing of it goes", async () => {
    noted();
    await writeARequest();
    await send();
    expect(sent[0]!.body.message).toBe("They ring at night.");
    quiet();
    await press("support-another");
    await settle();
    await type("support-subject", "The bells");
    await type("support-message", "Still ringing.");
    await press("support-parish-times");
    await press("support-parish-times");
    expect(stands(box())).toMatchObject({ checked: false });
    await send();
    expect(sent[1]!.body.message).toBe("Still ringing.");
  });

  it("a page with nobody signed in never offers it, and a request from nobody signed in never carries it", async () => {
    noted();
    // The page as somebody who is not signed in has it (src/account/useMember.ts: null only where
    // nobody was signed in when it opened): their own name and address are asked for.
    jest.spyOn(member, "useMember").mockReturnValue(null);
    await openAt("/support");
    expect(screen.getByTestId("support-name")).toBeTruthy();
    expect(screen.queryByTestId("support-parish-times")).toBeNull();
    // Asked for in code all the same: only a member's request carries them.
    await act(async () => {
      const words = {
        name: "Emma",
        email: "emma@example.com",
        subject: "The bells",
        message: "They ring at night.",
      };
      await sendSupport(null, words, { parishTimes: true });
    });
    expect(sent[0]!.body).toMatchObject({ name: "Emma", message: "They ring at night." });
  });
});
