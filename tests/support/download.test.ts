import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

/**
 * etviafidei.com/download (owner's item 32, after Help's /help/download): a phone goes
 * to its store once that listing exists; fetchers and desktops get the page, which
 * unfurls as the app icon and "Download Via Fidei". Google Play's listing is live; the App
 * Store's is not yet.
 */

import { middleware } from "@/middleware";
import { downloadWords, isLinkPreview, storeLinkFor, STORE_LINKS } from "@/lib/download";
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
const PLAY = "https://play.google.com/store/apps/details?id=com.averentium.viafidei";
const LIVE = { appStore: "https://apps.apple.com/app/id1", googlePlay: PLAY };

// The listings as they ship, put back after a test that tries others.
const shipped = { ...STORE_LINKS };
afterEach(() => {
  Object.assign(STORE_LINKS, shipped);
});

const visit = (ua?: string, method = "GET") =>
  middleware(
    new NextRequest(
      new Request("https://etviafidei.com/download", {
        method,
        headers: ua ? { "user-agent": ua } : {},
      }),
    ),
  );

describe("which visitor goes to a store", () => {
  it("ships with Google Play's listing, and without the App Store's until that is live", () => {
    expect(STORE_LINKS).toEqual({ appStore: "", googlePlay: PLAY });
    for (const ua of [ANDROID, ANDROID_TABLET]) expect(storeLinkFor(ua)).toBe(PLAY);
    for (const ua of [IPHONE, MAC, WINDOWS, "", GOOGLEBOT, WHATSAPP, IMESSAGE]) {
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
    expect(downloadWords()).toBe("download.googlePlayOnly");
    expect(downloadWords(LIVE)).toBe("download.description");
    expect(downloadWords({ ...LIVE, googlePlay: "" })).toBe("download.appStoreOnly");
    expect(downloadWords({ appStore: "", googlePlay: "" })).toBe("download.comingSoon");
  });
});

describe("the middleware on /download", () => {
  it("as it ships: an Android phone goes to Google Play, and everyone else gets the page", () => {
    const res = visit(ANDROID);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(PLAY);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("vary")).toBe("User-Agent");
    for (const ua of [IPHONE, MAC, WINDOWS, GOOGLEBOT, WHATSAPP, IMESSAGE, undefined]) {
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

describe("how /download unfurls", () => {
  it("says 'Download Via Fidei' everywhere, with the app icon alone as a square card", () => {
    const meta = downloadMetadata(createTranslator("en"));
    expect(meta.title).toEqual({ absolute: "Download Via Fidei" });
    const og = meta.openGraph as {
      title: string;
      images: Array<{ url: string; width: number; height: number; alt: string }>;
    };
    expect(og.title).toBe("Download Via Fidei");
    expect(og.images).toEqual([
      expect.objectContaining({
        url: "/download/via-fidei-app-icon.png",
        width: 1024,
        height: 1024,
      }),
    ]);
    expect(og.images[0]!.alt).toBeTruthy();
    const twitter = meta.twitter as { card: string; title: string };
    expect(twitter).toMatchObject({ card: "summary", title: "Download Via Fidei" });
  });

  it("describes itself in the words the page shows", () => {
    const meta = downloadMetadata(createTranslator("en"));
    const words =
      "Via Fidei is now on Google Play, for Android phones and tablets. The app for iPhone and iPad is coming soon. Until then, all of Via Fidei is here on the website.";
    expect(meta.description).toBe(words);
    expect(meta.openGraph?.description).toBe(words);
    expect(meta.twitter?.description).toBe(words);
  });

  it("is the app icon itself, byte for byte", async () => {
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
