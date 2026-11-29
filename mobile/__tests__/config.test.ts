import type { ExpoConfig } from "expo/config";

import { MAX_SCALE } from "@/components/Text";
import { type } from "@/theme/tokens";

function load(variant: string | undefined): ExpoConfig {
  const before = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    let cfg: ExpoConfig | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require("../app.config") as {
        default: (ctx: { config: Partial<ExpoConfig> }) => ExpoConfig;
      };
      cfg = mod.default({ config: {} });
    });
    return cfg!;
  } finally {
    if (before === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = before;
  }
}

describe("App Transport Security", () => {
  it("store builds are HTTPS-only, with no local-network exception", () => {
    const ats = load(undefined).ios?.infoPlist?.NSAppTransportSecurity as Record<string, boolean>;
    expect(ats).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: false });
    expect(
      (load("production").ios?.infoPlist?.NSAppTransportSecurity as Record<string, boolean>)
        .NSAllowsLocalNetworking,
    ).toBe(false);
  });

  it("only a development build may reach the local network over HTTP", () => {
    const ats = load("development").ios?.infoPlist?.NSAppTransportSecurity as Record<
      string,
      boolean
    >;
    expect(ats).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true });
  });
});

describe("largest text sizes", () => {
  const largest = (role: keyof typeof type, scale = 3.2) =>
    type[role].size * Math.min(scale, MAX_SCALE[role] ?? Infinity);

  it("the page title stays the largest text, and each heading above the next", () => {
    for (const role of ["section", "subsection", "cardTitle", "lede", "meta", "label"] as const) {
      expect(largest(role)).toBeLessThan(largest("pageTitle"));
    }
    expect(largest("subsection")).toBeLessThan(largest("section"));
    expect(largest("cardTitle")).toBeLessThan(largest("subsection"));
  });

  it("reading text still grows fully", () => {
    expect(MAX_SCALE.body).toBeUndefined();
    expect(MAX_SCALE.prayer).toBeUndefined();
  });
});
