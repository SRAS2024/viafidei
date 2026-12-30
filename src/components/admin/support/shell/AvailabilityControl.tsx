"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { supportReturnPath } from "@/lib/support/list-names";

import { AvailabilitySwitch } from "./AvailabilitySwitch";

/**
 * The Availability switch, told which page it is on: the list (with its `?page=`) or the
 * ticket in the address, as the route will accept it (`supportReturnPath`; the Queue
 * otherwise). A plain form posted without JavaScript then comes back to that page rather than
 * to the Queue.
 *
 * Its own Client Component only because the address is read with `next/navigation`, which the
 * switch itself stays free of. The server's render has the address too (the Support area is
 * rendered per request), so the field is in the HTML a browser without JavaScript posts.
 */
export function AvailabilityControl({ initial }: { initial: boolean }) {
  const pathname = usePathname();
  const page = useSearchParams()?.get("page") ?? null;
  const here = supportReturnPath(page === null ? pathname : `${pathname}?page=${page}`);
  return <AvailabilitySwitch initial={initial} returnTo={here} />;
}
