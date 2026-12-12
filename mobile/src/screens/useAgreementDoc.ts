import { useCallback, useEffect, useRef, useState } from "react";

import { locale as accountLocale } from "@/account";
import { getAccountApi } from "@/api";
import type { AgreementCheck, AgreementDoc } from "@/api/account";

/**
 * The Agreement (the Terms & Conditions and the Privacy Policy) a member is asked to agree to,
 * in the reader's language: the server's own, or the copy saved on this device while it cannot
 * be asked; null when there is neither. `reload` asks again, past any kept copy, and resolves
 * with the answer. (The pages that show its text have their own way to it: LegalText.tsx.)
 *
 * `asked`: the version the server said must be agreed to, or null when it has not said. The
 * text this run has at hand is another one when the app was open before that version came: then
 * the server is asked for its own.
 */
export function useAgreementDoc(asked: string | null): {
  doc: AgreementDoc | null;
  loading: boolean;
  reload: () => Promise<AgreementCheck>;
} {
  const [state, setState] = useState<{ doc: AgreementDoc | null; loading: boolean }>({
    doc: null,
    loading: true,
  });
  const live = useRef(true);
  const load = useCallback(
    async (fresh: boolean) => {
      const api = getAccountApi();
      let check = await api.agreementCheck(accountLocale(), fresh);
      if (!fresh && check.doc && !check.saved && check.doc.version !== asked) {
        check = await api.agreementCheck(accountLocale(), true);
      }
      if (live.current) setState({ doc: check.doc, loading: false });
      return check;
    },
    [asked],
  );
  useEffect(() => {
    live.current = true;
    void load(false);
    return () => {
      live.current = false;
    };
  }, [load]);
  return { ...state, reload: () => load(true) };
}
