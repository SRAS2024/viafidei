import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { fontVariables } from "./_fonts";
import "./globals.css";
import { Header, Footer } from "@/components/layout";
import { ErrorPageLabelsProvider } from "@/components/layout/ErrorPageLabels";
import { NavigationPendingStatus } from "@/components/layout/NavigationPendingStatus";
import { SkipLink } from "@/components/layout/SkipLink";
import { TitleKeeper } from "@/components/layout/TitleKeeper";
import { LoginRequiredLabelsProvider } from "@/components/ui/LoginRequiredPopup";
import { PrayerLanguageProvider } from "@/components/ui/PrayerLanguageChips";
import { ShareLabelsProvider } from "@/components/ui/ShareButton";
import { PrayAlongLabelsProvider } from "@/components/pray-along/PrayAlongButton";
import { appConfig } from "@/lib/config";
import { APP_STORE_ID, DOWNLOAD_PATH } from "@/lib/download";
import { requireUser } from "@/lib/auth/user";
import { prisma } from "@/lib/db/client";
import { PRAYER_LANGUAGE_CHOICES } from "@/lib/content-shared/prayer-language-choices";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { getThemeCookieValue } from "@/lib/i18n/theme-cookie";

const SITE_METADATA: Metadata = {
  metadataBase: new URL(appConfig.canonicalUrl),
  title: {
    default: "Via Fidei · The Way of Faith",
    template: "%s · Via Fidei",
  },
  description:
    "A Catholic platform of prayers, saints, sacramental guidance, liturgy, and parish discovery, presented with reverence and clarity.",
  openGraph: {
    title: "Via Fidei",
    description: "A Catholic companion: prayers, saints, liturgy, and parish discovery.",
    url: appConfig.canonicalUrl,
    siteName: "Via Fidei",
    type: "website",
    // Default branded share image (the crucifix mark + wordmark) for pages
    // without their own — content detail pages override this with the item's
    // own title via buildPublishedMetadata.
    images: [
      {
        url: "/api/og?title=Via+Fidei&type=The+Way+of+Faith",
        width: 1200,
        height: 630,
        alt: "Via Fidei",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Via Fidei",
    description: "A Catholic companion: prayers, saints, liturgy, and parish discovery.",
    images: ["/api/og?title=Via+Fidei&type=The+Way+of+Faith"],
  },
  // The crucifix logo is the universal favicon EVERYWHERE — browser tab + address
  // bar (favicon.ico / 32px PNG), iOS home-screen (apple-touch-icon 180px),
  // Android/PWA + share fallbacks (192/512 PNG via the web manifest). All are
  // the crucifix centered on the brand cream, generated from crucifix-logo.png.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
  manifest: "/site.webmanifest",
  robots: { index: true, follow: true },
};

/**
 * Safari's own banner for the app, at the top of the website's pages on an iPhone or iPad.
 * Not in the admin console, not on /download (which is about nothing else), and not on a
 * page the app itself opened (middleware's `x-vf-app`).
 */
export async function generateMetadata(): Promise<Metadata> {
  const requested = await headers();
  const pathname = requested.get("x-pathname") ?? "";
  const under = (root: string) => pathname === root || pathname.startsWith(`${root}/`);
  const withBanner = !under("/admin") && !under(DOWNLOAD_PATH) && requested.get("x-vf-app") !== "1";
  return withBanner ? { ...SITE_METADATA, itunes: { appId: APP_STORE_ID } } : SITE_METADATA;
}

// Match the mobile browser chrome (iOS status-bar / address-bar area) to the
// resolved theme's page background, so dark mode doesn't leave a light "strip"
// at the very top of the screen. Driven by the SAME theme cookie that sets
// `data-theme`, so it is exact whether the theme came from the system or an
// in-app toggle. `#fbf8f1` / `#2e2e2e` are the light / dark `--paper` values.
/** The prayer languages a chip can offer, each named in the reader's language. */
const PRAYER_LANGUAGE_CODES = PRAYER_LANGUAGE_CHOICES;

export async function generateViewport(): Promise<Viewport> {
  const theme = await getThemeCookieValue();
  return { themeColor: theme === "dark" ? "#2e2e2e" : "#fbf8f1" };
}

/** A signed-in member's saved prayer language, so their Latin or Greek follows them. */
async function memberPrayerLanguage(): Promise<{ member: boolean; saved: string | null }> {
  try {
    const user = await requireUser();
    if (!user) return { member: false, saved: null };
    const profile = await prisma.profile.findUnique({
      where: { userId: user.id },
      select: { prayerLanguage: true },
    });
    return { member: true, saved: profile?.prayerLanguage ?? null };
  } catch {
    return { member: false, saved: null };
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const { t } = await getTranslator();
  const theme = await getThemeCookieValue();
  const prayerLanguage = await memberPrayerLanguage();
  // Admin pages have their own visual chrome (the admin login form's
  // brand header, the AdminSection layout). Showing the public site
  // navigation above them would imply the operator can still reach
  // /prayers, /saints, etc. from the admin console — they can, but the
  // mixed surface is confusing. Suppress the public Header/Footer on
  // any /admin route by reading the x-pathname header the middleware
  // sets on every request.
  const pathname = (await headers()).get("x-pathname") ?? "";
  const isAdminRoute = pathname.startsWith("/admin");
  return (
    <html lang={locale} data-theme={theme} className={fontVariables}>
      <body className="flex min-h-screen flex-col">
        <TitleKeeper />
        {isAdminRoute ? null : <SkipLink label={t("common.skipToContent")} />}
        {isAdminRoute ? null : <Header />}
        <main
          id="main-content"
          className={
            isAdminRoute
              ? // The console draws its own width, bar and sidebar (src/app/admin/layout.tsx).
                "w-full flex-1"
              : // The gutter gives way at enlarged text on a phone, where the words need the room.
                "mx-auto w-full max-w-6xl flex-1 px-[min(1rem,5vw)] pb-8 pt-6 sm:px-6 sm:pt-8"
          }
        >
          <ShareLabelsProvider
            labels={{
              share: t("share.action"),
              shareItem: t("share.item"),
              copied: t("share.copied"),
              failed: t("share.failed"),
            }}
          >
            <LoginRequiredLabelsProvider
              labels={{
                message: t("loginRequired.message"),
                loginLabel: t("nav.login"),
                registerLabel: t("loginRequired.createAccount"),
                closeLabel: t("loginRequired.close"),
              }}
            >
              <PrayerLanguageProvider
                setup={{
                  readerLanguage: locale,
                  names: Object.fromEntries(
                    PRAYER_LANGUAGE_CODES.map((code) => [code, t(`prayerLanguage.${code}`)]),
                  ),
                  groupLabel: t("prayerLanguage.group"),
                  groupFor: t("prayerLanguage.groupFor"),
                  member: prayerLanguage.member,
                  saved: prayerLanguage.saved,
                }}
              >
                <PrayAlongLabelsProvider
                  labels={{
                    play: t("prayAlong.play"),
                    pause: t("prayAlong.pause"),
                    resume: t("prayAlong.resume"),
                    stop: t("prayAlong.stop"),
                    preparing: t("prayAlong.preparing"),
                    loading: t("prayAlong.status.loading"),
                    playing: t("prayAlong.status.playing"),
                    paused: t("prayAlong.status.paused"),
                    waiting: t("prayAlong.status.waiting"),
                    stopped: t("prayAlong.status.stopped"),
                    finished: t("prayAlong.status.finished"),
                    unavailable: t("prayAlong.status.unavailable"),
                    missing: t("prayAlong.status.missing"),
                    error: t("prayAlong.status.error"),
                    retry: t("prayAlong.status.retry"),
                    retryShown: t("prayAlong.status.retryShown"),
                    speed: t("prayAlong.speed"),
                    locale,
                  }}
                >
                  <ErrorPageLabelsProvider
                    labels={{
                      title: t("errorPage.title"),
                      body: t("errorPage.body"),
                      tryAgain: t("parishes.locate.tryAgain"),
                      home: t("nav.home"),
                      reference: t("errorPage.reference"),
                    }}
                  >
                    {children}
                  </ErrorPageLabelsProvider>
                </PrayAlongLabelsProvider>
              </PrayerLanguageProvider>
            </LoginRequiredLabelsProvider>
          </ShareLabelsProvider>
        </main>
        {isAdminRoute ? null : <Footer />}
        <NavigationPendingStatus label={t("common.loading")} />
      </body>
    </html>
  );
}
