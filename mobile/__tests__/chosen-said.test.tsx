/**
 * 1.4: a choice that changes the words of a page beside it is answered with those words: another
 * month in a calendar, another set of mysteries in the Rosary.
 */
import { act, fireEvent, screen } from "expo-router/testing-library";
import { render } from "@testing-library/react-native";

import { MonthHeader } from "@/components/DatePicker";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { landedOn, listen, openAt, press, quiet, said, settle, spoken } from "./support/app";
import { newSite, site } from "./support/site";

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
  });
});
afterEach(() => jest.restoreAllMocks());

it("another month is named, and the last there is stays where it is", async () => {
  const shown = jest.fn();
  await render(<MonthHeader shown={{ y: 2026, m: 11 }} onMonth={shown} />);
  await press("next-month");
  expect(shown).toHaveBeenLastCalledWith({ y: 2027, m: 0 });
  expect(said()).toEqual(["January 2027"]);
  quiet();
  await press("previous-month");
  expect(shown).toHaveBeenLastCalledWith({ y: 2026, m: 10 });
  expect(said()).toEqual(["November 2026"]);
  expect(landedOn()).toBeUndefined();
});

it("another set of mysteries says on which days it is prayed", async () => {
  const set = (key: string, name: string, days: string) => ({
    key,
    name,
    days,
    mysteries: [{ number: 1, name: "The Annunciation", fruit: "Humility" }],
  });
  site.answers["/items/guide/how-to-pray-the-rosary"] = {
    id: "g1",
    type: "guide",
    slug: "how-to-pray-the-rosary",
    title: "How to Pray the Rosary",
    url: "",
    body: {
      blocks: [],
      rosary: {
        todaySet: "joyful",
        sets: [
          set("joyful", "Joyful Mysteries", "Monday & Saturday"),
          set("sorrowful", "Sorrowful Mysteries", "Tuesday & Friday"),
        ],
      },
      prayers: [],
    },
  };
  await openAt("/guides/how-to-pray-the-rosary");
  await settle();
  quiet();
  await fireEvent.press(screen.getByLabelText(/^Sorrowful Mysteries/));
  await spoken();
  expect(said()).toEqual([expect.stringMatching(/Tuesday.*Friday/)]);
  expect(screen.getByText(said()[0]!)).toBeTruthy();
});
