import { createRequire } from "node:module";

import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const nextConfig = require("../../next.config.js") as {
  images?: { remotePatterns?: unknown[]; domains?: unknown[]; dangerouslyAllowSVG?: boolean };
};

/**
 * The image optimizer (/_next/image) fetches and decodes only the site's own files. It
 * used to allow all of res.cloudinary.com and images.unsplash.com (any account, any path)
 * though no page uses next/image: anyone could make the server fetch and decode their own
 * Cloudinary files, which reached the SVG-as-AVIF decoder bypass fixed in Next 15.5.29
 * (GHSA-7qx7-33qx-rqx2). Next itself is on 15.5.29 since 2026-12-05; the allow-list stays
 * empty all the same.
 */
describe("the image optimizer", () => {
  it("allows no remote image at all", () => {
    expect(nextConfig.images?.remotePatterns ?? []).toEqual([]);
    expect(nextConfig.images?.domains ?? []).toEqual([]);
  });

  it("never decodes SVG", () => {
    expect(nextConfig.images?.dangerouslyAllowSVG ?? false).toBe(false);
  });
});
