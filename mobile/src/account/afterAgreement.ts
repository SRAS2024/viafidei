import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

import { useAccount } from "@/store/account";
import { showAgreement } from "@/sync/account";

/**
 * For a page whose change the server held until the Agreement is accepted (403
 * agreement_required). The function it gives back shows the Agreement; once the member is back
 * with it accepted, `again` runs, so what they asked for is done without asking twice. Closed
 * without accepting, nothing runs: the page goes on saying why it waits. The page is only just
 * back by then: what comes of `again` is said with announceAfterClosing, or the page's own move
 * of the screen reader cuts it off.
 */
export function useAfterAgreement(): (again: () => void) => void {
  const waiting = useRef<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      const again = waiting.current;
      waiting.current = null;
      const { user, agreementRequired } = useAccount.getState();
      if (again && user && !agreementRequired) again();
    }, []),
  );
  return useCallback((again) => {
    waiting.current = again;
    showAgreement();
  }, []);
}
