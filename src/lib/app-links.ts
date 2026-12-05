/**
 * Universal links (iOS) and App Links (Android) for etviafidei.com: shared links,
 * notifications, the /i/<id> stable links and the verification email's "Verify email" link
 * open in the Via Fidei app when it is installed, and in the browser otherwise.
 *
 * Config-driven so no code change is needed when the apps ship:
 *   APPLE_APP_IDS                    comma-separated "<TeamID>.<bundle id>"
 *                                    (default 9PS2WKDYU3.com.averentium.viafidei)
 *   APP_LINKS_VERIFY_EMAIL           "1" claims the verification email's "Verify email"
 *                                    link for the app. Off until every app build that can
 *                                    be installed routes /verify-email (docs/api-v1.md §7.6):
 *                                    an installed build that does not would open on Today
 *                                    and verify nothing. While off, the link opens the
 *                                    website's page on every device, which verifies it.
 *   ANDROID_APP_PACKAGE              default com.averentium.viafidei
 *   ANDROID_APP_SHA256_FINGERPRINTS  comma-separated SHA-256 signing-certificate
 *                                    fingerprints ("AB:CD:…"), from the apps lane's
 *                                    upload key and Play App Signing. Until set,
 *                                    assetlinks.json is an empty list (no app claims
 *                                    the links, so they open in the browser).
 */

export const DEFAULT_APPLE_APP_ID = "9PS2WKDYU3.com.averentium.viafidei";
export const DEFAULT_ANDROID_PACKAGE = "com.averentium.viafidei";

/** Every detail route, in the site's tab order, plus the stable id links. */
export const APP_LINK_PATHS = [
  "/prayers/*",
  "/saints/*",
  "/our-lady/*",
  "/devotions/*",
  "/novenas/*",
  "/guides/*",
  "/sacraments/*",
  "/spiritual-life/*",
  "/liturgy-history/*",
  "/popes/*",
  "/doctors/*",
  "/rites/*",
  "/parishes/*",
  "/i/*",
] as const;

/** Never opened in the app, whatever the patterns above say. */
export const APP_LINK_EXCLUDED = ["/download*", "/api/*", "/admin*", "/saints/today*"] as const;

/**
 * The "Verify email" link of the verification email (owner, 2026-12-05): once
 * APP_LINKS_VERIFY_EMAIL=1, it opens the app when it is installed, and the website's page
 * otherwise, which verifies it in the browser. Only the link with its token: the page
 * without one is the website's own code form, for a member signed in on the website. The
 * app sends the token to POST /api/v1/auth/verify-email-link (docs/api-v1.md §7.6).
 * Android's App Links need no entry in assetlinks.json; the app's intent filter lists the
 * path (§1.3).
 */
export const APP_LINK_VERIFY_EMAIL = { path: "/verify-email", query: { token: "?*" } } as const;

/** Whether the AASA claims the verification link for the app (APP_LINKS_VERIFY_EMAIL=1). */
export function verifyEmailLinkOpensApp(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.APP_LINKS_VERIFY_EMAIL ?? "").trim() === "1";
}

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function appleAppIds(env: NodeJS.ProcessEnv = process.env): string[] {
  const ids = list(env.APPLE_APP_IDS).filter((id) => /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/.test(id));
  return ids.length ? ids : [DEFAULT_APPLE_APP_ID];
}

export function appleAppSiteAssociation(env: NodeJS.ProcessEnv = process.env) {
  const appIDs = appleAppIds(env);
  const verifyEmail = verifyEmailLinkOpensApp(env);
  return {
    applinks: {
      apps: [],
      details: [
        {
          appIDs,
          components: [
            ...APP_LINK_EXCLUDED.map((path) => ({ "/": path, exclude: true })),
            ...APP_LINK_PATHS.map((path) => ({ "/": path })),
            ...(verifyEmail
              ? [{ "/": APP_LINK_VERIFY_EMAIL.path, "?": { ...APP_LINK_VERIFY_EMAIL.query } }]
              : []),
          ],
          // iOS 12 and earlier read these (they cannot match a query, so the path alone).
          paths: [
            ...APP_LINK_EXCLUDED.map((path) => `NOT ${path}`),
            ...APP_LINK_PATHS,
            ...(verifyEmail ? [APP_LINK_VERIFY_EMAIL.path] : []),
          ],
          appID: appIDs[0],
        },
      ],
    },
    webcredentials: { apps: appIDs },
  };
}

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function androidAssetLinks(env: NodeJS.ProcessEnv = process.env) {
  const fingerprints = list(env.ANDROID_APP_SHA256_FINGERPRINTS)
    .map((f) => f.toUpperCase())
    .filter((f) => FINGERPRINT.test(f));
  if (fingerprints.length === 0) return [];
  const packageName = (env.ANDROID_APP_PACKAGE ?? "").trim() || DEFAULT_ANDROID_PACKAGE;
  return [
    {
      relation: [
        "delegate_permission/common.handle_all_urls",
        "delegate_permission/common.get_login_creds",
      ],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
