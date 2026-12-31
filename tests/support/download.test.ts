import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

/**
 * etviafidei.com/download (owner's item 32, after Help's /help/download): a phone goes
 * to its store; fetchers and desktops get the page, which unfurls as the share card.
 * /download/ios and /download/android, the badges' links, send every browser to their
 * store and unfurl the same. Both listings are live.
 */

import { middleware } from "@/middleware";
import {
  downloadWords,
  isLinkPreview,
  storeLinkFor,
  STORE_LINKS,
  STORE_PATHS,
} from "@/lib/download";
import { downloadMetadata } from "@/app/download/_metadata";
import { createTranslator } from "@/lib/i18n/translator";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const IMESSAGE =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";
const ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
/** Google's own crawler calls itself an Android phone. */
const GOOGLEBOT =
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const WHATSAPP = "WhatsApp/2.24.25.78 A";
const APPLE = "https://apps.apple.com/app/id6843226456";
const PLAY = "https://play.google.com/store/apps/details?id=com.averentium.viafidei";
const LIVE = { appStore: "https://apps.apple.com/app/id1", googlePlay: PLAY };

// The listings as they ship, put back after a test that tries others.
const shipped = { ...STORE_LINKS };
afterEach(() => {
  Object.assign(STORE_LINKS, shipped);
});

const visit = (ua?: string, method = "GET", path = "/download") =>
  middleware(
    new NextRequest(
      new Request(`https://etviafidei.com${path}`, {
        method,
        headers: ua ? { "user-agent": ua } : {},
      }),
    ),
  );

describe("which visitor goes to a store", () => {
  it("ships with both listings", () => {
    expect(STORE_LINKS).toEqual({ appStore: APPLE, googlePlay: PLAY });
    expect(storeLinkFor(IPHONE)).toBe(APPLE);
    for (const ua of [ANDROID, ANDROID_TABLET]) expect(storeLinkFor(ua)).toBe(PLAY);
    for (const ua of [MAC, WINDOWS, "", GOOGLEBOT, WHATSAPP, IMESSAGE]) {
      expect(storeLinkFor(ua), ua).toBeNull();
    }
  });

  it("sends phones to their own store once the listings exist", () => {
    expect(storeLinkFor(IPHONE, LIVE)).toBe(LIVE.appStore);
    expect(storeLinkFor(ANDROID, LIVE)).toBe(LIVE.googlePlay);
    expect(storeLinkFor(MAC, LIVE)).toBeNull();
    expect(storeLinkFor("", LIVE)).toBeNull();
  });

  it("never sends a link-preview fetcher, even one that says it is a phone", () => {
    expect(isLinkPreview(IMESSAGE)).toBe(true);
    expect(storeLinkFor(`${IPHONE} Twitterbot/1.0`, LIVE)).toBeNull();
    expect(storeLinkFor("WhatsApp/2.24 iPhone", LIVE)).toBeNull();
  });
});

describe("the words for what can be had now", () => {
  it("promise only what a store has", () => {
    expect(downloadWords()).toBe("download.description");
    expect(downloadWords({ ...LIVE, appStore: "" })).toBe("download.googlePlayOnly");
    expect(downloadWords({ ...LIVE, googlePlay: "" })).toBe("download.appStoreOnly");
    expect(downloadWords({ appStore: "", googlePlay: "" })).toBe("download.comingSoon");
  });
});

describe("the middleware on /download", () => {
  it("as it ships: a phone goes to its store, and everyone else gets the page", () => {
    const res = visit(ANDROID);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(PLAY);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("vary")).toBe("User-Agent");
    expect(visit(IPHONE).headers.get("location")).toBe(APPLE);
    for (const ua of [MAC, WINDOWS, GOOGLEBOT, WHATSAPP, IMESSAGE, undefined]) {
      const page = visit(ua);
      expect(page.status, ua).toBe(200);
      expect(page.headers.get("location"), ua).toBeNull();
    }
  });

  it("lets every visitor through to the page while no listing exists", () => {
    Object.assign(STORE_LINKS, { appStore: "", googlePlay: "" });
    for (const ua of [IPHONE, ANDROID]) expect(visit(ua).headers.get("location")).toBeNull();
  });

  it("redirects a phone with a private, per-agent answer once its listing exists", () => {
    Object.assign(STORE_LINKS, LIVE);
    const res = visit(IPHONE);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(LIVE.appStore);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("vary")).toBe("User-Agent");
    expect(visit(IMESSAGE).headers.get("location")).toBeNull();
    expect(visit(IPHONE, "POST").headers.get("location")).toBeNull();
  });
});

describe("the badges' links", () => {
  it("send every browser to the store they name, whatever it runs on", () => {
    for (const ua of [IPHONE, ANDROID, ANDROID_TABLET, MAC, WINDOWS]) {
      for (const [path, store] of [
        [STORE_PATHS.ios, APPLE],
        [STORE_PATHS.android, PLAY],
      ] as const) {
        const res = visit(ua, "GET", path);
        expect(res.status, `${path} ${ua}`).toBe(302);
        expect(res.headers.get("location"), `${path} ${ua}`).toBe(store);
        expect(res.headers.get("cache-control")).toBe("private, no-store");
        expect(res.headers.get("vary")).toBe("User-Agent");
      }
    }
  });

  it("show the page, and so the card, to a preview fetcher or an agent without a name", () => {
    for (const ua of [IMESSAGE, WHATSAPP, GOOGLEBOT, undefined]) {
      for (const path of Object.values(STORE_PATHS)) {
        expect(visit(ua, "GET", path).headers.get("location"), `${path} ${ua}`).toBeNull();
      }
    }
  });

  it("are the only addresses under /download that go anywhere", () => {
    expect(visit(IPHONE, "GET", "/download/windows").headers.get("location")).toBeNull();
    expect(visit(MAC, "POST", STORE_PATHS.ios).headers.get("location")).toBeNull();
  });
});

describe("how /download unfurls", () => {
  it("is the share card alone, captioned Via Fidei and The Way of Faith", () => {
    for (const path of ["/download", STORE_PATHS.ios, STORE_PATHS.android]) {
      const meta = downloadMetadata(createTranslator("en"), path);
      const caption = { title: "Via Fidei", description: "The Way of Faith" };
      expect(meta.openGraph).toMatchObject({
        ...caption,
        url: path,
        images: [
          {
            url: "/download/via-fidei-share-card.png?v=2",
            width: 1200,
            height: 630,
            type: "image/png",
            alt: "A crucifix beside the words Via Fidei, The Way of Faith",
          },
        ],
      });
      expect(meta.twitter).toMatchObject({ card: "summary_large_image", ...caption });
      expect(JSON.stringify(meta)).not.toMatch(/averentium/i);
    }
  });

  it("keeps the page's own title and words for the tab and a search", () => {
    const meta = downloadMetadata(createTranslator("en"));
    expect(meta.title).toEqual({ absolute: "Download Via Fidei" });
    expect(meta.description).toBe("The Via Fidei app for iPhone, iPad and Android.");
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(downloadMetadata(createTranslator("en"), STORE_PATHS.ios)).toMatchObject({
      alternates: { canonical: "/download" },
      robots: { index: false },
    });
  });

  it("draws the card at the size it is declared", async () => {
    const { readFileSync } = await import("node:fs");
    const png = readFileSync("public/download/via-fidei-share-card.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("lines the card up by its letters: one left edge, one right edge, equal margins", async () => {
    const { default: sharp } = await import("sharp");
    const { data, info } = await sharp("public/download/via-fidei-share-card.png")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const drawn = (x: number, y: number) => {
      const at = (y * info.width + x) * info.channels;
      return [0, 1, 2].reduce((sum, c) => sum + Math.abs(data[at + c]! - data[c]!), 0) > 150;
    };
    /** The first and last drawn column between two columns, over some rows. */
    const edges = (from: number, to: number, rows: number[]) => {
      const columns = Array.from({ length: to - from }, (_, i) => from + i).filter((x) =>
        rows.some((y) => drawn(x, y)),
      );
      return { left: columns[0]!, right: columns.at(-1)! };
    };
    const rows = Array.from({ length: info.height }, (_, y) => y);
    // The words begin past the arm of the cross; a clear row parts the two lines.
    const words = 435;
    const inked = rows.filter((y) => edges(words, info.width, [y]).left !== undefined);
    const gap = inked.findIndex((y, i) => i > 0 && y - inked[i - 1]! > 20);
    const name = edges(words, info.width, inked.slice(0, gap));
    const way = edges(words, info.width, inked.slice(gap));
    expect(Math.abs(way.left - name.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(way.right - name.right)).toBeLessThanOrEqual(1);
    const cross = edges(0, words, rows);
    expect(Math.abs(cross.left - (info.width - 1 - name.right))).toBeLessThanOrEqual(1);
  });

  it("has the app icon itself on the page, byte for byte", async () => {
    const { readFileSync } = await import("node:fs");
    const shipped = readFileSync("public/download/via-fidei-app-icon.png");
    const icon = readFileSync(
      "ios/ViaFideiCommandCentre/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png",
    );
    expect(shipped.equals(icon)).toBe(true);
  });

  it("is titled in the reader's language", () => {
    expect(downloadMetadata(createTranslator("es")).title).toEqual({
      absolute: "Descargar Via Fidei",
    });
  });
});
