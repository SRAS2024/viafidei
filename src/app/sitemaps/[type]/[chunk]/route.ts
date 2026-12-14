import { promisify } from "node:util";
import { gunzip } from "node:zlib";

import { sitemapChunkGzip } from "@/lib/data/sitemap";
import { acceptsGzip } from "@/lib/http/accept-encoding";

export const dynamic = "force-dynamic";

const gunzipAsync = promisify(gunzip);

/**
 * One chunk of the sitemap: at most SITEMAP_CHUNK_SIZE URLs for one content
 * type. `[chunk]` carries a ".xml" suffix so crawlers see a file-shaped URL
 * (/sitemaps/saint/0.xml). An unknown type or an out-of-range chunk returns a
 * valid, empty `<urlset>` rather than a 404 — a crawler that guessed a URL
 * should not see an error.
 *
 * The XML is kept gzipped (src/lib/data/sitemap.ts sitemapChunkGzip) and sent as
 * it is to a client that accepts gzip, which every major crawler does: a parish
 * chunk is about 0.8 MB that way instead of 8.6 MB. Any other client gets the same
 * XML uncompressed. Next does not compress a route handler's response itself.
 */
export async function GET(req: Request, ctx: { params: Promise<{ type: string; chunk: string }> }) {
  const { type, chunk } = await ctx.params;
  const index = Number.parseInt(chunk.replace(/\.xml$/i, ""), 10);
  const gz = await sitemapChunkGzip(type.toLowerCase(), Number.isFinite(index) ? index : 0);

  const headers: Record<string, string> = {
    "content-type": "application/xml; charset=utf-8",
    "cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
    vary: "Accept-Encoding",
  };
  if (acceptsGzip(req.headers.get("accept-encoding"))) {
    return new Response(gz, { headers: { ...headers, "content-encoding": "gzip" } });
  }
  return new Response(await gunzipAsync(gz), { headers });
}
