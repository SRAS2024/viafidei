import { useCallback, useEffect, useRef } from "react";

import { useAfterAgreement, whenAccepted } from "@/account/afterAgreement";
import { showAgreement } from "@/sync/account";

/**
 * For what the account holds until the Terms & Conditions are accepted. The function it gives
 * back shows them, and goes on once they are: on the page that asked, when the member is back on
 * it (`here`), or wherever they are when they had left that page before the answer came
 * (`elsewhere`). `id` is what waits: of each, only what was asked for last goes on.
 */
export function useOnceAccepted(): (
  id: string,
  here: () => void,
  elsewhere?: () => unknown,
) => void {
  const afterAgreement = useAfterAgreement();
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  return useCallback(
    (id, here, elsewhere = here) => {
      if (!left.current) {
        afterAgreement(here);
        return;
      }
      whenAccepted(id, () => void elsewhere());
      showAgreement();
    },
    [afterAgreement],
  );
}
