/**
 * @vitest-environment jsdom
 */
/**
 * Settings > Log out of every device. It asks first, says what it is doing and what came of
 * it, and never claims more than it knows: an answer that got lost on the way is not "done"
 * until the next try finds this browser logged out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LogOutEverywhere } from "@/app/profile/settings/LogOutEverywhere";

const labels = {
  heading: "Log out of every device",
  body: "This ends every login to your account at once.",
  confirmTitle: "Log out of every device?",
  confirmBody: "You will be logged out in this browser too.",
  cancel: "Cancel",
  busy: "Logging you out of every device…",
  rateLimited: "Too many attempts.",
  noAnswer: "No answer came back.",
  failed: "There was a problem on our side.",
};

const DONE = "/login?notice=logged_out_everywhere";
const LOGIN_ENDED = "/login?notice=login_ended&next=/profile/settings";

const originalLocation = window.location;
const assign = vi.fn();
const fetchMock = vi.fn();

const answer = (status: number, body: unknown = { ok: status === 200 }) =>
  new Response(JSON.stringify(body), { status });
const loggedOutAlready = () => answer(401, { ok: false, error: "unauthorized", message: "ended" });
const noLogin = () => answer(401, { ok: false, error: "unauthorized" });

beforeEach(() => {
  fetchMock.mockReset();
  assign.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  // jsdom's own location.assign is "not implemented" and throws.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { href: "http://localhost/profile/settings", assign },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

const control = () => screen.getByRole("button", { name: labels.heading });

async function pressAndConfirm(user = userEvent.setup()) {
  await user.click(control());
  const dialog = screen.getByRole("dialog", { name: labels.confirmTitle });
  await user.click(within(dialog).getByRole("button", { name: labels.heading }));
}

describe("Log out of every device", () => {
  it("has a heading, says what it does, and a button that asks before anything is sent", async () => {
    const user = userEvent.setup();
    render(<LogOutEverywhere account="u1" labels={labels} />);
    expect(screen.getByRole("heading", { level: 3, name: labels.heading })).toBeInTheDocument();
    expect(screen.getByText(labels.body)).toBeInTheDocument();

    await user.click(control());
    const dialog = screen.getByRole("dialog", { name: labels.confirmTitle });
    expect(dialog).toHaveAccessibleDescription(labels.confirmBody);
    // A stray Enter or a double press lands on Cancel, and logs nobody out.
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["Cancel", (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Enter}")],
    ["Escape", (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
  ])("leaves every login alone on %s, with focus back on the button", async (_name, press) => {
    const user = userEvent.setup();
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await user.click(control());
    await press(user);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(control()).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("names the account the page belongs to, says it is at work, then goes to the page that says it is done", async () => {
    let arrive!: (res: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (arrive = resolve)));
    render(<LogOutEverywhere account="u1" labels={labels} />);
    const user = userEvent.setup();
    await pressAndConfirm(user);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/account/logout-all");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ account: "u1" });

    expect(screen.getByRole("status")).toHaveTextContent(labels.busy);
    expect(control()).toHaveAttribute("aria-disabled", "true");
    expect(control()).toHaveFocus();
    // Pressed again while it is at work: no dialog, and nothing more is sent.
    await user.click(control());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => arrive(answer(200, { ok: true, loggedOut: true })));
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith(DONE);
  });

  it("sends one request however fast it is pressed, and asks nothing more while it waits", async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));
    const user = userEvent.setup();
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await user.click(control());
    const confirm = within(screen.getByRole("dialog")).getByRole("button", {
      name: labels.heading,
    });
    // Both presses come before React has taken the dialog away.
    act(() => {
      confirm.click();
      confirm.click();
    });
    await user.click(control());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says when no answer came, and the next try that finds this browser logged out is done", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.noAnswer));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(control()).not.toHaveAttribute("aria-disabled");
    expect(assign).not.toHaveBeenCalled();

    // The first try had worked: only its answer was lost.
    fetchMock.mockResolvedValueOnce(loggedOutAlready());
    await pressAndConfirm();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(DONE));
  });

  it("clears the last message while it tries again, so the same words are said again", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.noAnswer));
    let fail!: (reason: Error) => void;
    fetchMock.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
    await pressAndConfirm();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await act(async () => fail(new TypeError("Failed to fetch")));
    expect(screen.getByRole("alert")).toHaveTextContent(labels.noAnswer);
  });

  it("stops waiting after half a minute, and says that no answer came", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError")),
          );
        }),
    );
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));
    await act(async () => vi.advanceTimersByTime(29_000));
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await act(async () => vi.advanceTimersByTime(1_500));
    expect(screen.getByRole("alert")).toHaveTextContent(labels.noAnswer);
    expect(control()).not.toHaveAttribute("aria-disabled");
  });

  it.each([
    [500, labels.failed],
    [502, labels.failed],
    [403, labels.failed],
    [400, labels.failed],
    [429, labels.rateLimited],
  ])(
    "says what went wrong when the server answers %i, and can be pressed again",
    async (status, words) => {
      fetchMock.mockResolvedValue(answer(status, { ok: false }));
      render(<LogOutEverywhere account="u1" labels={labels} />);
      await pressAndConfirm();
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(words));
      expect(assign).not.toHaveBeenCalled();
      expect(control()).not.toHaveAttribute("aria-disabled");
      expect(control()).toHaveFocus();
      await pressAndConfirm();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it("takes a page that is not our answer for a failure, whatever its status says", async () => {
    fetchMock.mockResolvedValue(new Response("<html>Wi-Fi login</html>", { status: 200 }));
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.failed));
    expect(assign).not.toHaveBeenCalled();
  });

  it("a server failure may have come after the work was done, so a browser found logged out is done", async () => {
    fetchMock.mockResolvedValueOnce(answer(502, {})).mockResolvedValueOnce(loggedOutAlready());
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.failed));
    await pressAndConfirm();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(DONE));
  });

  // The login here had ended some other way, or another member is logged in here now. The
  // other devices were not logged out, and the log-in page must say exactly that.
  it.each([
    ["this browser's login had ended", loggedOutAlready],
    ["nobody is logged in here", noLogin],
    ["another member is logged in here", () => answer(409, { ok: false, error: "conflict" })],
  ])("never says it is done when %s", async (_name, respond) => {
    fetchMock.mockResolvedValue(respond());
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(LOGIN_ENDED));
  });

  it("does not take a Log out in another tab, after a try that never left, for being done", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(noLogin());
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.noAnswer));
    await pressAndConfirm();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(LOGIN_ENDED));
  });

  it("does not take a refusal for too many tries for a try that may have worked", async () => {
    fetchMock
      .mockResolvedValueOnce(answer(429, { ok: false }))
      .mockResolvedValueOnce(loggedOutAlready());
    render(<LogOutEverywhere account="u1" labels={labels} />);
    await pressAndConfirm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(labels.rateLimited));
    await pressAndConfirm();
    await waitFor(() => expect(assign).toHaveBeenCalledWith(LOGIN_ENDED));
  });
});
