/**
 * Every button that says "Opens in your browser." opens it, also where the address that comes
 * with the content is http: two official texts (Inter caetera, Vox in Rama) and the websites of
 * some parishes are.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { createRef, type ReactElement } from "react";
import { AccessibilityInfo, Linking } from "react-native";

import type { ApiSource, HistoryEvent, ItemBody as Body } from "@/api/types";
import { ItemBody } from "@/components/ItemBody";
import { SourceEntry } from "@/components/Sources";
import { translate } from "@/i18n";
import { MyParishCard } from "@/parish/MyParishCard";
import { HistoryRow } from "@/screens/SectionParts";
import type { MyParish } from "@/store/settings";

const BULL = "http://mjp.univ-perp.fr/traites/1493bulle.htm";
const DECRETAL = "http://telma-chartes.irht.cnrs.fr/aposcripta/notice-acte/26666";
const PARISH = "http://www.asccsanford.org/";

let opened: string[];
beforeEach(() => {
  opened = [];
  jest.spyOn(Linking, "openURL").mockImplementation(async (url) => void opened.push(url));
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

/** Presses everything that says it opens the browser, and answers what each of them opened. */
async function pressAll(page: ReactElement, first?: string): Promise<[string, string[]][]> {
  await render(page);
  if (first) await fireEvent.press(screen.getByTestId(first));
  const out: [string, string[]][] = [];
  const ways = [...screen.queryAllByRole("button"), ...screen.queryAllByRole("link")].filter(
    (el) => el.props.accessibilityHint === translate("en", "common.opensBrowser"),
  );
  for (const way of ways) {
    opened = [];
    await fireEvent.press(way);
    await act(async () => undefined);
    out.push([way.props.accessibilityLabel as string, opened]);
  }
  return out;
}

it("a document's official text", async () => {
  expect(await pressAll(<ItemBody body={{ fullTextUrl: BULL }} />)).toEqual([
    ["Read the official text", [BULL]],
  ]);
});

it("a novena day's authorized text", async () => {
  const day = { eyebrow: "Day 1", title: "Trust", body: [], authorizedTextUrl: DECRETAL };
  const body: Body = {
    sections: [{ id: "days", heading: "Days", content: { kind: "disclosures", items: [day] } }],
  };
  const ways = await pressAll(<ItemBody body={body} />);
  expect(ways.map(([, to]) => to)).toEqual([[DECRETAL]]);
});

it("an event's official text, in the Church's history", async () => {
  const event: HistoryEvent = {
    slug: "inter-caetera",
    type: "church-document",
    title: "Inter caetera",
    year: 1493,
    dateLabel: "1493",
    links: [{ label: "Read the official text", url: BULL, external: true }],
    url: "https://etviafidei.com/liturgy-history/inter-caetera",
  };
  const ways = await pressAll(<HistoryRow e={event} />, "event-inter-caetera");
  expect(ways.map(([, to]) => to)).toEqual([[BULL]]);
});

it("a source and its licence", async () => {
  const source = {
    key: "s",
    title: "A source",
    url: DECRETAL,
    licence: { key: "pd", label: "Public domain", url: BULL },
  } as ApiSource;
  const ways = await pressAll(<SourceEntry source={source} />);
  expect(ways.map(([, to]) => to)).toEqual([[DECRETAL], [BULL]]);
});

describe("My Parish's website, from the parish's own card", () => {
  const card = (
    <MyParishCard
      parish={{ id: "p", slug: "all-souls", title: "All Souls" } as MyParish}
      websiteUrl={PARISH}
      headingRef={createRef()}
      onOpenPage={() => undefined}
      onChoose={() => undefined}
      onRemove={() => undefined}
    />
  );

  it("by its button", async () => {
    expect(await pressAll(card)).toEqual([["Open website in browser", [PARISH]]]);
  });

  it("by the action on its heading", async () => {
    await render(card);
    const heading = screen.getByTestId("my-parish-title");
    expect(within(heading).getByText("All Souls")).toBeTruthy();
    await fireEvent(heading, "accessibilityAction", { nativeEvent: { actionName: "website" } });
    await act(async () => undefined);
    expect(opened).toEqual([PARISH]);
  });
});
