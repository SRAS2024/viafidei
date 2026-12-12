/**
 * The address typed on one of the pages for getting in goes along to the one opened from it (Log
 * in to Forgot password or Create account, Create account to Log in): nobody types it twice. In
 * memory only, never in a route, and only for the page that opens with this press.
 */
import { useEffect, useState } from "react";

/** A page opens well within this; what is left over after it belongs to no page. */
export const CARRIED_FOR_MS = 5000;

let carried: { address: string; at: number } | null = null;

/** As the next page is opened: what stands in the email field now. */
export function carryEmail(address: string): void {
  carried = { address: address.trim(), at: Date.now() };
}

/** On the page that has just opened: the address it starts with ("" when none came along). */
export function useCarriedEmail(): string {
  const [address] = useState(() =>
    carried && Date.now() - carried.at < CARRIED_FOR_MS ? carried.address : "",
  );
  useEffect(() => {
    carried = null;
  }, []);
  return address;
}
