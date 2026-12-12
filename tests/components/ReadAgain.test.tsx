/**
 * @vitest-environment jsdom
 */
/**
 * Back and Forward bring a page of the profile as it was last read, and stop a refresh that
 * was on its way. What was changed on one page must not be there as before on the next.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const refresh = vi.fn();
let page = "/profile/goals";
vi.mock("next/navigation", () => ({
  usePathname: () => page,
  useRouter: () => ({ refresh }),
}));

import { sendJournalEntry } from "@/app/profile/journal/journal-save";
import { sendChange } from "@/app/profile/member-change";
import { noteChange, ReadAgain } from "@/app/profile/ReadAgain";
import { noteSaved } from "@/components/profile/saved-here";

/** The profile's layout: what moves between its pages, and what a refresh sends again. */
function openProfile() {
  let readAt = 1;
  const { rerender } = render(<ReadAgain readAt={readAt} />);
  const show = () => rerender(<ReadAgain readAt={readAt} />);
  return {
    goTo(path: string) {
      page = path;
      show();
    },
    refreshArrives() {
      readAt += 1;
      show();
    },
  };
}

beforeEach(() => {
  refresh.mockReset();
  page = "/profile/goals";
});

afterEach(() => {
  // Whatever a test changed has been read again by the next one.
  openProfile().refreshArrives();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("reads nothing again when nothing was changed", () => {
  const profile = openProfile();
  profile.goTo("/profile/goals/completed");
  profile.goTo("/profile/goals");
  expect(refresh).not.toHaveBeenCalled();
});

it("reads each page again after a change, until a refresh is back", () => {
  const profile = openProfile();
  noteChange();
  expect(refresh).not.toHaveBeenCalled();
  profile.goTo("/profile/goals/completed");
  expect(refresh).toHaveBeenCalledTimes(1);
  // Back before it had come, which stopped it.
  profile.goTo("/profile/goals");
  expect(refresh).toHaveBeenCalledTimes(2);
  profile.refreshArrives();
  profile.goTo("/profile/milestones");
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("reads the page again when the reader comes back to the profile from elsewhere", () => {
  openProfile();
  noteChange();
  cleanup();
  openProfile();
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("leaves the page as it is while there is no connection, and reads the next one after", () => {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const profile = openProfile();
  noteChange();
  profile.goTo("/profile/milestones");
  expect(refresh).not.toHaveBeenCalled();
  onLine.mockReturnValue(true);
  profile.goTo("/profile/goals");
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("reads the profile again after a favorite was saved on the item's own page", () => {
  noteSaved("prayers", "hail-mary", true);
  openProfile();
  expect(refresh).toHaveBeenCalledTimes(1);
});

describe("what counts as a change", () => {
  const entry = { title: "A title", body: "Some words." };
  it.each([
    ["a change that was made", 200, () => sendChange("/api/goals/g1", "DELETE"), 1],
    ["what is gone already", 404, () => sendChange("/api/goals/g1", "DELETE"), 1],
    ["what was finished elsewhere", 409, () => sendChange("/api/goals/g1", "PATCH", {}), 1],
    ["a change that was not made", 500, () => sendChange("/api/goals/g1", "PATCH", {}), 0],
    ["a goal that was only read", 200, () => sendChange("/api/goals/g1", "GET"), 0],
    ["a journal entry saved", 200, () => sendJournalEntry("/api/journal", "POST", entry), 1],
    ["an entry that was not", 500, () => sendJournalEntry("/api/journal", "POST", entry), 0],
  ])("%s", async (_, status, send, times) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({}, { status })),
    );
    const profile = openProfile();
    await send();
    profile.goTo("/profile");
    expect(refresh).toHaveBeenCalledTimes(times);
  });
});
