/**
 * The sign-up's birth field as the form knows it (1.4, design D7): one value, a month and a
 * year, or none yet. The whole form is in sign-up.test.tsx.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { createRef, useState } from "react";
import { Pressable } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ViewRef } from "@/a11y";
import { BirthDateField, type BirthDate } from "@/components";
import { useSettings } from "@/store/settings";

const heldId = (ref: { current: ViewRef | null }) =>
  (ref.current as unknown as { props: { testID: string } } | null)?.props.testID;

/** A form that keeps what the field tells it, as sign-up does, and can let go of it. */
function Form({
  onChange,
  fieldRef,
  error,
  first = null,
}: {
  onChange: (v: BirthDate) => void;
  fieldRef?: React.Ref<ViewRef>;
  error?: string | null;
  first?: BirthDate | null;
}) {
  const [value, setValue] = useState<BirthDate | null>(first);
  return (
    <>
      <BirthDateField
        ref={fieldRef}
        value={value}
        error={error}
        onChange={(v) => {
          onChange(v);
          setValue(v);
        }}
      />
      <Pressable testID="form-clear" onPress={() => setValue(null)} />
    </>
  );
}
const inApp = (el: React.ReactElement) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}
  >
    {el}
  </SafeAreaProvider>
);
async function choose(list: "month" | "year", value: number) {
  await act(async () => fireEvent.press(screen.getByTestId(`sign-up-${list}`)));
  await act(async () =>
    fireEvent.press(within(screen.getByTestId(`${list}-sheet`)).getByTestId(`${list}-${value}`)),
  );
}
const spoken = () =>
  ["sign-up-month", "sign-up-year"].map(
    (id) => screen.getByTestId(id).props.accessibilityLabel as string,
  );

beforeEach(async () => {
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});

it.each([
  ["the month, then the year", ["month", "year"]],
  ["the year, then the month", ["year", "month"]],
] as const)("%s: the form hears once, when both are known", async (_name, steps) => {
  const onChange = jest.fn();
  await render(inApp(<Form onChange={onChange} />));
  expect(spoken()).toEqual(["Month of birth, Not chosen", "Year of birth, Not chosen"]);
  await choose(steps[0], steps[0] === "month" ? 5 : 1990);
  // Half an answer is the field's own: drawn and spoken, not yet the form's.
  expect(onChange).not.toHaveBeenCalled();
  expect(spoken()).toEqual(
    steps[0] === "month"
      ? ["Month of birth, May", "Year of birth, Not chosen"]
      : ["Month of birth, Not chosen", "Year of birth, 1990"],
  );
  await choose(steps[1], steps[1] === "month" ? 5 : 1990);
  expect(onChange.mock.calls).toEqual([[{ month: 5, year: 1990 }]]);
  expect(spoken()).toEqual(["Month of birth, May", "Year of birth, 1990"]);
  // Changing one keeps the other.
  await choose("month", 12);
  expect(onChange.mock.calls.slice(1)).toEqual([[{ month: 12, year: 1990 }]]);
});

it("it shows what the form holds, and nothing once the form lets go of it", async () => {
  await render(inApp(<Form onChange={jest.fn()} first={{ month: 1, year: 2001 }} />));
  expect(spoken()).toEqual(["Month of birth, January", "Year of birth, 2001"]);
  await choose("year", 1999);
  expect(spoken()).toEqual(["Month of birth, January", "Year of birth, 1999"]);
  await fireEvent.press(screen.getByTestId("form-clear"));
  expect(spoken()).toEqual(["Month of birth, Not chosen", "Year of birth, Not chosen"]);
});

it("its ref is the list still to be answered, so the form can put the screen reader there", async () => {
  const ref = createRef<ViewRef>();
  await render(inApp(<Form onChange={jest.fn()} fieldRef={ref} />));
  expect(heldId(ref)).toBe("sign-up-month");
  await choose("month", 5);
  expect(heldId(ref)).toBe("sign-up-year");
  await choose("year", 1990);
  expect(heldId(ref)).toBe("sign-up-month");
});

it("an error is written under the field", async () => {
  const onChange = jest.fn();
  const { rerender } = await render(inApp(<Form onChange={onChange} />));
  expect(screen.queryByTestId("sign-up-birth-error")).toBeNull();
  await rerender(inApp(<Form onChange={onChange} error="Choose the month and the year." />));
  expect(screen.getByTestId("sign-up-birth-error")).toHaveTextContent(
    "Choose the month and the year.",
  );
});
