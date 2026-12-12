/**
 * Universal links (iOS) and App Links (Android) for etviafidei.com: shared links,
 * notifications, the /i/<id> stable links and the verification email's "Verify email" link
 * open in the Via Fidei app when it is installed, and in the browser otherwise.
 *
 * The two published apps stand here, so a server needs no setting for their links. What
 * names an app is public: both files are read by every phone. Each can be set otherwise:
 *   APPLE_APP_IDS                    comma-separated "<TeamID>.<bundle id>"
 *   APP_LINKS_VERIFY_EMAIL           "0" leaves the verification email's "Verify email"
 *                                    link to the website's page on every iPhone
 *   ANDROID_APP_PACKAGE              the Android app's package name
 *   ANDROID_APP_SHA256_FINGERPRINTS  comma-separated SHA-256 fingerprints ("AB:CD:…") of
 *                                    the certificates the Android app is signed with; they
 *                                    take the place of the ones below
 * A setting that holds nothing usable is as if it were not set.
 */

export const DEFAULT_APPLE_APP_ID = "9PS2WKDYU3.com.averentium.viafidei";
export const DEFAULT_ANDROID_PACKAGE = "com.averentium.viafidei";

/**
 * The certificates com.averentium.viafidei is signed with. An installed app's certificate must
 * be among them, or Android opens the links in the browser without a word. Google signs what
 * Google Play installs (Play Console, App integrity), so a key changed there belongs here too.
 */
export const DEFAULT_ANDROID_FINGERPRINTS = [
  // Google Play's app signing key.
  "D4:75:09:E6:82:27:57:6B:B9:0E:27:F7:D3:B5:3E:19:68:25:EA:4B:0C:B7:08:A8:78:3B:BB:D2:DC:40:FE:59",
  // The same, post-quantum.
  "48:4B:2B:42:32:45:E9:91:78:E8:FA:77:ED:69:50:E0:98:30:2B:94:36:6B:DE:6A:82:F0:10:4E:84:E7:A9:78",
  // Google Play's app signing key before that one: phones that installed the app with it keep it.
  "70:3F:8B:1B:A2:BE:5B:CB:E2:3D:40:03:EB:AF:99:42:FD:08:A2:28:A7:4F:58:47:6E:AD:6C:45:58:0D:D8:44",
  // The upload key, which signs the builds made on our own machines.
  "DC:C5:3A:11:3F:60:BD:A2:6F:13:95:35:45:FF:28:99:80:8A:D5:21:F7:DA:80:68:FC:95:87:BD:A0:5D:34:1C",
] as const;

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
 * The "Verify email" link of the verification email opens the app when it is installed, and the
 * website's page otherwise, which verifies it in the browser. Every build of the app that can be
 * installed has a page for it. Only the link with its token: the page without one is the
 * website's own code form, for a member signed in on the website. The app sends the token to
 * POST /api/v1/auth/verify-email-link (docs/api-v1.md §7.6). Android's App Links need no entry in
 * assetlinks.json; the app's intent filter lists the path (§1.3).
 */
export const APP_LINK_VERIFY_EMAIL = { path: "/verify-email", query: { token: "?*" } } as const;

/** Whether the AASA claims the verification link for the app: APP_LINKS_VERIFY_EMAIL=0 does not. */
export function verifyEmailLinkOpensApp(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.APP_LINKS_VERIFY_EMAIL ?? "").trim() !== "0";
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

function androidFingerprints(env: NodeJS.ProcessEnv): string[] {
  const set = list(env.ANDROID_APP_SHA256_FINGERPRINTS)
    .map((f) => f.toUpperCase())
    .filter((f) => FINGERPRINT.test(f));
  return set.length ? set : [...DEFAULT_ANDROID_FINGERPRINTS];
}

export function androidAssetLinks(env: NodeJS.ProcessEnv = process.env) {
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
        sha256_cert_fingerprints: androidFingerprints(env),
      },
    },
  ];
}
