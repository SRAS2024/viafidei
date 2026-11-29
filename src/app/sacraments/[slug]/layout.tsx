import type { ReactNode } from "react";

import { gateDetailRoute } from "@/lib/data/detail-gate";

export const dynamic = "force-dynamic";

/**
 * Before anything streams: a live item renders, an old slug of one answers 308 to its
 * current address, anything else a real 404 (see gateDetailRoute).
 */
export default async function SacramentDetailLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  await gateDetailRoute(["SACRAMENT"], (await params).slug);
  return children;
}
