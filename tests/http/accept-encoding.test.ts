/**
 * Accept-Encoding for the gzipped sitemap chunks (src/lib/http/accept-encoding.ts): gzip
 * only when the client names it with a q-value above 0; plain otherwise, also when unsure.
 */
import { describe, expect, it } from "vitest";

import { acceptsGzip } from "@/lib/http/accept-encoding";

describe("acceptsGzip", () => {
  it("takes gzip as the crawlers ask for it, in any case and spacing", () => {
    for (const header of [
      "gzip",
      "gzip, deflate, br",
      "deflate, gzip",
      "GZIP",
      " gzip ;q=1",
      "gzip;q=0.5",
      "gzip; q=0.001",
      "br;q=1.0, gzip;q=0.8, *;q=0.1",
    ]) {
      expect(acceptsGzip(header), header).toBe(true);
    }
  });

  it("takes x-gzip, gzip's old name", () => {
    expect(acceptsGzip("x-gzip")).toBe(true);
    expect(acceptsGzip("X-Gzip;q=0.7")).toBe(true);
  });

  it("refuses gzip a client refuses, under either name", () => {
    for (const header of ["gzip;q=0", "gzip;q=0.000", "x-gzip;q=0", "gzip, x-gzip;q=0"]) {
      expect(acceptsGzip(header), header).toBe(false);
    }
  });

  it("sends plain XML when there is nothing clear", () => {
    for (const header of [
      null,
      undefined,
      "",
      "*",
      "identity",
      "deflate, br",
      "gzip;q=2",
      "gzip;q=.5",
      "gzip;q=nonsense",
      "gzipped",
    ]) {
      expect(acceptsGzip(header), String(header)).toBe(false);
    }
  });
});
