/**
 * Everything that is pressed is at least 44 pt high on iPhone and iPad and 48 dp on Android: the
 * size comes from the theme (useTheme().minTarget), never from a number written beside it.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import ts from "typescript";

import { Facts, SectionBody } from "@/components/ItemBody";
import { ReadingsView } from "@/components/ReadingsView";
import { TimeStepper } from "@/components/TimeStepper";
import { JumpLinks } from "@/screens/ItemScreen";
import { HistoryRow } from "@/screens/SectionParts";
import { ThemeProvider } from "@/theme";

import { all, at, parse, sources } from "./support/source";

jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn() }),
}));

/** What is only drawn, never pressed, and about as large as a target. */
const ONLY_DRAWN: Readonly<Record<string, string>> = {
  "src/components/Sheet.tsx": "width: 36", // the little bar at the top of a sheet
};

describe("the files of the app", () => {
  const SIZE = /^(?:min|max)?(?:height|width)$/i;
  it("no size that could be a target's is written as a number", () => {
    const written = sources(/\.tsx?$/)
      .filter((file) => !file.includes("i18n/"))
      .flatMap((file) =>
        all(parse(file), ts.isPropertyAssignment)
          .filter((p) => SIZE.test(p.name.getText().replace(/["']/g, "")))
          .filter((p) => ts.isNumericLiteral(p.initializer))
          .filter((p) => {
            const n = Number((p.initializer as ts.NumericLiteral).text);
            return n >= 36 && n < 48;
          })
          .filter((p) => ONLY_DRAWN[file] !== p.getText())
          .map((p) => `${at(p)} ${p.getText()}`),
      );
    expect(written).toEqual([]);
  });
});

describe.each([
  ["ios", 44],
  ["android", 48],
] as const)("%s: at least %i", (os, least) => {
  const draw = async (node: React.ReactElement) => {
    jest.replaceProperty(Platform, "OS", os);
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 402, height: 874 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>{node}</ThemeProvider>
      </SafeAreaProvider>,
    );
  };
  afterEach(() => jest.restoreAllMocks());

  const heightOf = (element: { props: { style?: unknown } }) =>
    (StyleSheet.flatten(element.props.style as never) as { minHeight?: number }).minHeight;
  const links = () => screen.getAllByRole("link");
  const eachIsWhole = (count: number) => {
    expect(links()).toHaveLength(count);
    for (const link of links()) expect(heightOf(link)).toBeGreaterThanOrEqual(least);
  };

  it("the links at the top of a guide, also sideways", async () => {
    await draw(
      <JumpLinks
        links={[
          { id: "a", title: "Tips" },
          { id: "b", title: "Steps" },
        ]}
      />,
    );
    eachIsWhole(2);
    for (const link of links()) {
      const { minWidth } = StyleSheet.flatten(link.props.style) as { minWidth?: number };
      expect(minWidth).toBeGreaterThanOrEqual(least);
    }
  });

  it("the readings' own page, and where a missing one is read", async () => {
    await draw(
      <ReadingsView
        readings={{
          date: "2026-12-12",
          title: "Our Lady of Guadalupe",
          sourceUrl: "https://bible.usccb.org/bible/readings/121226.cfm",
          sourceName: "USCCB",
          sections: [{ kind: "READING", citation: "Zec 2:14-17", body: null } as never],
        }}
      />,
    );
    eachIsWhole(2);
  });

  it("a novena day's authorized text, and a fact's pages", async () => {
    await draw(
      <>
        <Facts
          facts={[
            {
              label: "Feast",
              value: "December 12",
              links: [{ title: "Our Lady of Guadalupe", type: "apparition", slug: "guadalupe" }],
            } as never,
          ]}
        />
        <SectionBody
          section={
            {
              id: "days",
              content: {
                kind: "disclosures",
                items: [
                  {
                    eyebrow: "Day 1",
                    title: "For all who suffer",
                    body: [],
                    authorizedTextUrl: "https://www.usccb.org/prayers",
                  },
                ],
              },
            } as never
          }
        />
      </>,
    );
    eachIsWhole(2);
  });

  it("the links of an event of the Church's history", async () => {
    await draw(
      <HistoryRow
        e={
          {
            slug: "nicaea",
            type: "history-event",
            title: "First Council of Nicaea",
            dateLabel: "May 20, 325",
            kind: "council",
            document: { title: "The Nicene Creed", url: "https://etviafidei.com/documents/creed" },
            links: [
              { label: "Official text", url: "https://www.vatican.va/creed", external: true },
            ],
          } as never
        }
      />,
    );
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /First Council of Nicaea/ }));
    });
    eachIsWhole(2);
  });

  it("the hour and the minutes of a reminder", async () => {
    await draw(<TimeStepper label="Time" hour={8} minute={0} onChange={() => undefined} />);
    for (const name of ["Time, Hour", "Time, Minutes"]) {
      expect(heightOf(screen.getByLabelText(name))).toBeGreaterThanOrEqual(least);
    }
  });
});
