/**
 * Support inside the app (docs/api-v1.md §7.13), as a member writes to it: the request goes as the
 * member, also when the server has ended their login meanwhile, once however often Send request is
 * pressed, and they are told its number. What each answer means: support.test.ts.
 */
import { act, screen } from "expo-router/testing-library";

import { ApiError } from "@/api/errors";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { landedOn, listen, openAt, press, pressOf, quiet, said, settle, type } from "./support/app";

const mockToken = jest.fn<Promise<string | null>, []>();
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  const offline = async () => {
    throw new Err("offline", 0);
  };
  return {
    apiBase: async () => "https://etviafidei.com/api/v1",
    getApiClient: () => ({ cached: async () => null, get: offline, store: async () => undefined }),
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
const realFetch = global.fetch;

beforeEach(async () => {
  sent = [];
  answer = async () => FILED;
  mockToken.mockReset().mockResolvedValue("access-1");
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const request = {
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    };
    sent.push(request);
    const { status, body } = await answer(request);
    return { status, json: async () => body };
  }) as unknown as typeof fetch;
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
  });
});
afterEach(async () => {
  global.fetch = realFetch;
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

async function writeARequest() {
  await openAt("/support");
  await type("support-subject", " The bells ");
  await type("support-message", " They ring at night. ");
  quiet();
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
  await press("support-submit");
  await settle();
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
  });
  expect(screen.getByTestId("support-done")).toBeTruthy();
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
  await press("support-submit");
  await settle();
  expect(sent[0]!.body.name).toBe("emma.dawson@example.com");
});

it.each([
  ["a number", 41],
  ["text, as servers from before 1.4 send it", "41"],
])(
  "sent: the form goes, and the cursor is on what stands there, its number (%s) too",
  async (_how, number) => {
    answer = async () => ({ status: 201, body: { ok: true, outcome: "filed", number } });
    await writeARequest();
    await press("support-submit");
    await settle();
    expect(said()).toEqual(["Sending your request…"]);
    expect(landedOn()).toBe("support-done");
    expect(screen.getByTestId("support-done").props.accessibilityLabel).toBe(
      "Thank you. Your request has reached our support team. We will reply by email. Your request number is 41.",
    );
    expect(screen.getByText("Your request number is 41.")).toBeTruthy();
  },
);

it("another one: the form is there again, empty, and the page is named again", async () => {
  await writeARequest();
  await press("support-submit");
  await settle();
  await press("support-another");
  await settle();
  expect(landedOn()).toBe("screen-title");
  expect(screen.getByTestId("support-message")).toHaveDisplayValue("");
});

it("pressed twice before the page draws again, one request is sent", async () => {
  await writeARequest();
  const send = pressOf(screen.getByTestId("support-submit"));
  await act(async () => {
    send();
    send();
  });
  await settle();
  expect(sent).toHaveLength(1);
});

it("not sent: said once, written, every word still here, and Send request sends it", async () => {
  answer = async () => {
    throw new TypeError("Network request failed");
  };
  await writeARequest();
  await press("support-submit");
  await settle();
  const words =
    "Your request could not be sent. Please check your internet connection and try again. Your message is still here.";
  expect(said()).toEqual(["Sending your request…", words]);
  expect(screen.getByTestId("support-error")).toHaveTextContent(words);
  expect(screen.getByTestId("support-message")).toHaveDisplayValue(" They ring at night. ");
  answer = async () => FILED;
  await press("support-submit");
  await settle();
  expect(sent).toHaveLength(2);
  expect(screen.getByTestId("support-done")).toBeTruthy();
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
  // The landing is drawn, and then it is named: what became of the request comes after that.
  for (let i = 0; i < 5; i++) await settle();
  expect(landedOn()).toBe("landing-heading");
  expect(said().at(-1)).toMatch(/Your request has reached our support team/);
});
