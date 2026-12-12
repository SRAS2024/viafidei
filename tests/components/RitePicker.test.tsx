/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { RitePicker } from "@/app/profile/settings/RitePicker";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const LOGGED_OUT = { signedOut: "Kept in this browser.", logInNewTab: "Log in" };

/** Lets the gathered save go out and its answer come back. */
async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(800);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("RitePicker", () => {
  it("keeps the saved word apart from its mark, or VoiceOver hears nothing", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <RitePicker
        initialRite="ROMAN"
        groups={[
          { label: "Latin Church", options: [{ value: "ROMAN", label: "Roman" }] },
          { label: "Byzantine tradition", options: [{ value: "BYZANTINE", label: "Byzantine" }] },
        ]}
        label="Rite"
        savedLabel="Saved"
        failedLabel="Your choice could not be saved."
        loggedOut={LOGGED_OUT}
      />,
    );
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    fireEvent.change(screen.getByRole("combobox", { name: "Rite" }), {
      target: { value: "BYZANTINE" },
    });
    // Nothing is said until the account has kept it.
    expect(status).toBeEmptyDOMElement();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Safari's accessibility tree drops the rest of a line of text that begins with
    // something hidden from it. Side by side in a flex row, each is a line of its own.
    expect(status).toHaveClass("flex");
    const [mark, word] = Array.from(status.children);
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(word).toHaveTextContent(/^Saved$/);
    expect(word).not.toHaveAttribute("aria-hidden");
    for (const node of status.childNodes) expect(node.nodeType).toBe(Node.ELEMENT_NODE);
  });

  it("says the choice was not saved when the account refuses it, and sends only the last of many", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <RitePicker
        initialRite="ROMAN"
        groups={[
          {
            label: "Churches",
            options: [
              { value: "ROMAN", label: "Roman" },
              { value: "BYZANTINE", label: "Byzantine" },
              { value: "MARONITE", label: "Maronite" },
            ],
          },
        ]}
        label="Rite"
        savedLabel="Saved"
        failedLabel="Your choice could not be saved."
        loggedOut={LOGGED_OUT}
      />,
    );
    const menu = screen.getByRole("combobox", { name: "Rite" });
    fireEvent.change(menu, { target: { value: "BYZANTINE" } });
    fireEvent.change(menu, { target: { value: "MARONITE" } });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(
        String(
          (fetchMock.mock.calls[0] as unknown[])[1] &&
            (fetchMock.mock.calls[0] as [string, RequestInit])[1].body,
        ),
      ),
    ).toEqual({ church: "MARONITE" });
    expect(screen.getByRole("status")).toHaveTextContent("Your choice could not be saved.");
  });
});
