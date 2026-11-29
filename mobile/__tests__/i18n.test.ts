import { spawnSync } from "node:child_process";
import path from "node:path";

import { APP_DICTIONARIES } from "@/i18n/app";
import { translate } from "@/i18n";
import {
  LOCALE_LABELS,
  matchLocale,
  resolveLocale,
  SPEECH_LANGUAGE,
  SUPPORTED_LOCALES,
} from "@/i18n/locales";

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("app dictionary", () => {
  const en = APP_DICTIONARIES.en;
  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))(
    "%s has every key, non-empty, same placeholders",
    (l) => {
      const d = APP_DICTIONARIES[l];
      expect(Object.keys(d).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(en)) {
        const tr = d[k as keyof typeof en];
        expect(tr.trim().length).toBeGreaterThan(0);
        expect(placeholders(tr)).toBe(placeholders(v));
      }
    },
  );

  it("every language has a label and a speech language", () => {
    for (const l of SUPPORTED_LOCALES) {
      expect(LOCALE_LABELS[l]).toBeTruthy();
      expect(SPEECH_LANGUAGE[l]).toBeTruthy();
    }
  });
});

describe("translate", () => {
  it("reads the website's words and falls back to English", () => {
    expect(translate("es", "site:nav.prayers")).toBe("Oraciones");
    expect(translate("ko", "site:nav.prayers")).not.toBe("");
    expect(translate("la", "site:brand.name")).toBe("Via Fidei");
  });

  it("interpolates and never crashes on an unknown key", () => {
    expect(translate("en", "loading.what", { what: "Prayers" })).toBe("Loading Prayers");
    expect(translate("en", "site:no.such.key")).toBe("no.such.key");
  });
});

describe("locale choice", () => {
  it("matches by language subtag; Filipino maps to tl", () => {
    expect(matchLocale("pt-BR")).toBe("pt");
    expect(matchLocale("zh-Hant-TW")).toBe("zh");
    expect(matchLocale("fil-PH")).toBe("tl");
    expect(matchLocale("ja-JP")).toBeNull();
  });

  it("an explicit choice wins, then the first device language spoken, then English", () => {
    expect(resolveLocale("la", ["es-MX"])).toBe("la");
    expect(resolveLocale(null, ["ja-JP", "fr-CA"])).toBe("fr");
    expect(resolveLocale(null, ["ja-JP"])).toBe("en");
  });
});

it("the app's copy of the website's dictionaries has not drifted", () => {
  const root = path.join(__dirname, "..");
  const res = spawnSync(
    path.join(root, "node_modules", ".bin", "tsx"),
    ["scripts/sync-site-i18n.ts", "--check"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  expect(res.stderr).toBe("");
  expect(res.status).toBe(0);
}, 60_000);
