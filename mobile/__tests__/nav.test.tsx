import { spawnSync } from "node:child_process";
import path from "node:path";

import { Stack } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";

import { redirectSystemPath } from "../app/+native-intent";
import { currentTab, inOwningTab, inTab, owningTab, useNav } from "@/routes/nav";

describe("a plain path opens inside the current tab", () => {
  it.each([
    ["/prayers/hail-mary", "(explore)", "/(tabs)/(explore)/prayers/hail-mary"],
    ["/prayers/x?title=The%20X", "(parish)", "/(tabs)/(parish)/prayers/x?title=The%20X"],
    ["/parishes/holy-name", "(content)", "/(tabs)/(content)/parishes/holy-name"],
    ["/search", "(content)", "/(tabs)/(content)/search"],
    ["/favorites", "(profile)", "/(tabs)/(profile)/favorites"],
    ["/sources/for/cmabc12345", "(explore)", "/(tabs)/(explore)/sources/for/cmabc12345"],
    ["/reminders/edit?id=r1", "(profile)", "/(tabs)/(profile)/reminders/edit?id=r1"],
  ] as const)("%s in %s → %s", (href, group, placed) => {
    expect(inTab(href, group)).toBe(placed);
  });

  it.each([
    "/",
    "/my-content",
    "/parish?choose=1",
    "/profile",
    "/(tabs)/(explore)/prayers/hail-mary",
    "/account/sign-in",
    "/verify-email",
    "/no/such/page",
    "/constructor/x",
    "../relative",
  ])("%s is left as it is (a tab root, a group path or a root route)", (href) => {
    expect(inTab(href, "(explore)")).toBe(href);
    expect(inTab(href, null)).toBe(href);
  });

  it("an href object keeps its params; one that needs no change is the same object", () => {
    expect(inTab({ pathname: "/reminders/edit", params: { id: "r1" } }, "(profile)")).toEqual({
      pathname: "/(tabs)/(profile)/reminders/edit",
      params: { id: "r1" },
    });
    const account = { pathname: "/account/verify-email", params: { email: "x" } };
    expect(inTab(account, "(explore)")).toBe(account);
  });

  it("the current tab comes from the focused route's segments", () => {
    expect(currentTab(["(tabs)", "(explore)", "prayers", "[slug]"])).toBe("(explore)");
    expect(currentTab(["(tabs)", "(content)"])).toBe("(content)");
    expect(currentTab(["account", "sign-in"])).toBeNull();
    expect(currentTab(["(tabs)", "(elsewhere)"])).toBeNull();
    expect(currentTab([])).toBeNull();
  });
});

describe("links and notifications open in the tab that owns the content", () => {
  it.each([
    ["/prayers/hail-mary", "(explore)"],
    ["/saints/saint-agnes", "(explore)"],
    ["/our-lady/lourdes", "(explore)"],
    ["/explore/litanies", "(explore)"],
    ["/i/cmabc123", "(explore)"],
    ["/sources/for/cmabc12345", "(explore)"],
    ["/search?q=rosary", "(explore)"],
    ["/parishes/holy-name", "(explore)"],
    ["/hours/evening", "(explore)"],
    ["/calendar", "(explore)"],
    ["/favorites", "(content)"],
    ["/reminders", "(content)"],
    ["/sources", "(profile)"],
  ])("%s → %s", (route, tab) => {
    expect(owningTab(route)).toBe(tab);
    expect(inOwningTab(route)).toBe(`/(tabs)/${tab}${route}`);
  });

  it.each([
    ["https://etviafidei.com/prayers/hail-mary", "/(tabs)/(explore)/prayers/hail-mary"],
    ["viafidei://novenas/st-joseph", "/(tabs)/(explore)/novenas/st-joseph"],
    ["https://etviafidei.com/parishes/holy-name", "/(tabs)/(parish)/parishes/holy-name"],
    ["https://etviafidei.com/liturgical-calendar", "/calendar"],
    ["https://etviafidei.com/parishes", "/parish"],
    ["https://etviafidei.com/", "/"],
    ["https://evil.example/prayers/hail-mary", "/"],
    ["https://etviafidei.com/verify-email", "/verify-email"],
  ])("the system path %s opens %s", async (input, route) => {
    // Once the saved settings are read (a finished first open) the answer is at once.
    expect(redirectSystemPath({ path: input, initial: true })).toBe(route);
    await expect(
      Promise.resolve(redirectSystemPath({ path: input, initial: false })),
    ).resolves.toBe(route);
  });
});

function Go({ to }: { to: string }) {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="button" onPress={() => nav.push(to)}>
      <Text>Go</Text>
    </Pressable>
  );
}

const StackLayout = () => <Stack screenOptions={{ headerShown: false }} />;
const Page = () => <Text>Page</Text>;
const FILES = {
  _layout: StackLayout,
  // A tab navigator shows only the screens its layout declares.
  "(tabs)/_layout": () => (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(today)" />
      <Tabs.Screen name="(prayers)" />
    </Tabs>
  ),
  "(tabs)/(today)/_layout": { default: StackLayout, unstable_settings: { anchor: "index" } },
  "(tabs)/(today)/index": () => <Go to="/prayers/hail-mary" />,
  "(tabs)/(prayers)/_layout": { default: StackLayout, unstable_settings: { anchor: "prayers" } },
  "(tabs)/(prayers)/prayers": () => <Go to="/prayers/hail-mary" />,
  "(tabs)/(today,prayers)/prayers/[slug]": Page,
  "account/sign-in": () => <Go to="/prayers/hail-mary" />,
};

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
/** The route names of the innermost focused stack (a tab's stack). */
function focusedStack(state: NavState | undefined): string[] {
  let s = state;
  let names: string[] = [];
  while (s) {
    names = s.routes.map((r) => r.name);
    s = s.routes[s.index ?? s.routes.length - 1]?.state;
  }
  return names;
}

describe("useNav with expo-router", () => {
  it.each([
    ["/", "(today)"],
    ["/prayers", "(prayers)"],
  ])("from %s, a prayer opens in %s with the tab's first page under it", async (url, tab) => {
    const r = await renderRouter(FILES as never, { initialUrl: url });
    await fireEvent.press(await screen.findByRole("button", { name: "Go" }));
    await waitFor(() => expect(r.getSegments()).toEqual(["(tabs)", tab, "prayers", "[slug]"]));
    expect(r.getPathname()).toBe("/prayers/hail-mary");
    expect(focusedStack(r.getRouterState() as NavState)).toEqual([
      tab === "(today)" ? "index" : "prayers",
      "prayers/[slug]",
    ]);
  });

  it("from outside the tabs, a page opens in the tab that owns it", async () => {
    const r = await renderRouter(FILES as never, { initialUrl: "/account/sign-in" });
    await fireEvent.press(await screen.findByRole("button", { name: "Go" }));
    await waitFor(() =>
      expect(r.getSegments()).toEqual(["(tabs)", "(prayers)", "prayers", "[slug]"]),
    );
    // Back from the page goes to the tab's first page.
    expect(focusedStack(r.getRouterState() as NavState)).toEqual(["prayers", "prayers/[slug]"]);
  });
});

describe("the lint rule", () => {
  const root = path.join(__dirname, "..");
  const lint = (file: string, code: string) =>
    spawnSync(
      process.execPath,
      [
        path.join(root, "node_modules", "eslint", "bin", "eslint.js"),
        "--stdin",
        "--stdin-filename",
        file,
        "--format",
        "json",
      ],
      { cwd: root, input: code, encoding: "utf8" },
    );
  const messages = (out: string) =>
    (JSON.parse(out) as { messages: { ruleId: string }[] }[])[0]!.messages.map((m) => m.ruleId);

  it("refuses useRouter and router from expo-router in app/ and src/, and allows useNav", () => {
    const bad = 'import { useRouter } from "expo-router";\nexport const r = useRouter;\n';
    expect(messages(lint("src/screens/Probe.tsx", bad).stdout)).toContain("no-restricted-imports");
    const global = 'import { router } from "expo-router";\nexport const r = router;\n';
    expect(messages(lint("app/(tabs)/probe.tsx", global).stdout)).toContain(
      "no-restricted-imports",
    );
    const good = 'import { useNav } from "@/routes/nav";\nexport const r = useNav;\n';
    expect(messages(lint("src/screens/Probe.tsx", good).stdout)).toEqual([]);
  }, 60_000);
});
