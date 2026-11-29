import { CACHE } from "@/lib/api-v1/http";

export const dynamic = "force-dynamic";

/** The API's front door: its version and where its contract is (docs/api-v1.md §8). */
export function GET() {
  return Response.json(
    {
      version: "1.0",
      docs: "https://github.com/SRAS2024/viafidei/blob/main/docs/api-v1.md",
    },
    { headers: { "cache-control": CACHE.content } },
  );
}
