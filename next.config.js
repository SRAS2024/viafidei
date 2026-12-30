const path = require("node:path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  // The middleware runs before every route and keeps a copy of the body, 10 MB of it unless
  // told otherwise: past that a route is handed a body cut off in the middle. A file attached
  // in Support may be 10 MB, and comes in a form that is a little longer (12 MB at most,
  // MAX_UPLOAD_REQUEST_BYTES in src/lib/support/attachment-rules.ts).
  experimental: { middlewareClientMaxBodySize: "13mb" },
  // Send every page's <title> with its first bytes, not streamed in after them. A
  // screen reader says the title first, and Next's route announcer reads it on every
  // client navigation: with streamed metadata the title was blank for a moment on
  // each move, so the announcer spoke over the page's own status messages. A missing
  // detail item answers a real 404 (and an old slug a 308): each [slug]/layout.tsx
  // decides before its loading.tsx boundary streams (src/lib/data/detail-gate.ts).
  htmlLimitedBots: /.*/,
  // Next 15 promoted `outputFileTracingIncludes` out of `experimental`
  // and the file-based `instrumentation.ts` no longer needs an
  // `experimental.instrumentationHook` flag (the runtime picks it up
  // automatically). Keeping the legacy keys in `experimental` would
  // print warnings on every build.
  //
  // The Next.js standalone tracer (NFT) only follows static `require`
  // calls, so it misses the platform-specific native binary that
  // `argon2` resolves at runtime via `node-gyp-build`. Without these
  // globs, every route that touches the auth library —
  // /api/auth/login, /api/auth/register, /admin/login, and any page
  // that imports from `@/lib/auth` — crashes with
  // "No native build was found for platform=linux ..." in production.
  outputFileTracingIncludes: {
    "*": [
      "./node_modules/argon2/prebuilds/**/*",
      "./node_modules/argon2/argon2.cjs",
      "./node_modules/argon2/package.json",
    ],
  },
  // No remote image goes through the image optimizer: no page uses next/image, and the
  // old allow-list (all of res.cloudinary.com and images.unsplash.com, any path) only let
  // anyone use /_next/image to fetch and decode any Cloudinary account's files, which
  // reached the SVG-as-AVIF decoder bypass fixed in Next 15.5.29 (GHSA-7qx7-33qx-rqx2).
  images: { remotePatterns: [] },
  // Next 15.5 forgets the page Back leads to on a move within a page; the loader says how.
  webpack(config) {
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/](esm[\\/])?client[\\/]components[\\/]router-reducer[\\/]aliased-prefetch-navigations\.js$/,
      use: path.join(__dirname, "scripts/webpack/router-keeps-back-pages-loader.js"),
    });
    // It also loads the whole page anew when a refresh gets no answer, over the reader's head; ditto.
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/](esm[\\/])?client[\\/]components[\\/]router-reducer[\\/](fetch-server-response|reducers[\\/]refresh-reducer)\.js$/,
      use: path.join(__dirname, "scripts/webpack/router-refresh-keeps-page-loader.js"),
    });
    // It also brings a reader back to a page given up before it came, or leaves it empty; ditto.
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/](esm[\\/])?client[\\/]components[\\/](layout-router|router-reducer[\\/]reducers[\\/](server-patch|navigate)-reducer)\.js$/,
      use: path.join(__dirname, "scripts/webpack/router-lets-a-page-go-loader.js"),
    });
    // Next 15.5's React can lose a client navigation; the loader says how, and when to drop it.
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom(-experimental)?[\\/]cjs[\\/]react-dom-(client|profiling)\.[a-z]+\.js$/,
      use: path.join(__dirname, "scripts/webpack/react-lost-ping-loader.js"),
    });
    // It can also lose its place in a page that is still loading, and draw it all again; ditto.
    config.module.rules.push({
      test: /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom(-experimental)?[\\/]cjs[\\/]react-dom-(client|profiling)\.[a-z]+\.js$/,
      use: path.join(__dirname, "scripts/webpack/react-hydration-replay-loader.js"),
    });
    return config;
  },
  async redirects() {
    return [
      // The Marian section moved from /spiritual-guidance to /our-lady.
      // Preserve old links (and any cached search/parish links) with a
      // permanent redirect.
      { source: "/spiritual-guidance", destination: "/our-lady", permanent: true },
      { source: "/spiritual-guidance/:slug*", destination: "/our-lady/:slug*", permanent: true },
      // The old Liturgy & History index (until 2026-06) and its timeline (until 2026-05):
      // the timeline is /history. Answered here, before anything streams: the index page's
      // own redirect came after its loading skeleton, as a 200 that refreshed a second
      // later, and the old timeline address was a 404. Its entries' pages,
      // /liturgy-history/<slug>, stay where they are.
      { source: "/liturgy-history", destination: "/history", permanent: true },
      { source: "/liturgy-history/timeline", destination: "/history", permanent: true },
      // A member's saved prayers, saints, apparitions, devotions and parishes each had a
      // page until 2026-05; they are one page now, each kind a filter on it.
      {
        source: "/profile/prayers",
        destination: "/profile/favorites?type=PRAYER",
        permanent: true,
      },
      { source: "/profile/saints", destination: "/profile/favorites?type=SAINT", permanent: true },
      {
        source: "/profile/apparitions",
        destination: "/profile/favorites?type=APPARITION",
        permanent: true,
      },
      {
        source: "/profile/devotions",
        destination: "/profile/favorites?type=DEVOTION",
        permanent: true,
      },
      {
        source: "/profile/parishes",
        destination: "/profile/favorites?type=PARISH",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
