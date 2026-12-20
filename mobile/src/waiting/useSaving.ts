import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { useStore, type StoreApi } from "zustand";

import { announceAfterClosing, useAnnounced } from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import type { ScreenHandle } from "@/components/Screen";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { useAccount } from "@/store/account";
import { useNotKept, type NamedStore } from "@/store/phone";
import { sameWords } from "./compare";
import { whyNow, type Why } from "./model";
import { isUnkept, leftAsItWas, type Saved } from "./send";
import { useOnceAccepted } from "./useOnceAccepted";
import type { NotThere } from "./useWaits";
import { isWatched } from "./watched";
import { pressReason, toldReason } from "./words";

/** A store in which things wait (src/waiting/model.ts). */
type Keeps = { waiting: readonly { id: string; why: Why | null }[] };
type Keeper = NamedStore & Pick<StoreApi<Keeps>, "getState" | "getInitialState" | "subscribe">;

/** What a save takes from its form. */
export type Form<F> = {
  fields: F;
  /** The words the form had when the writing began; what differs from them was changed here. */
  opened: F;
  /** What it is saved as: the id of what the form opened with, or what an earlier save got. */
  id: string | null;
};

/**
 * How a form saves (a journal, a goal, a milestone). What it saves is on this phone first, where
 * it stands in its list from then on, and goes to the account at once or when it can: the form
 * says so (`said`) and closes (`done`) either way. One that the account refuses stays open and
 * says why, and the next save changes the same thing and does not make another. Where the Terms &
 * Conditions wait they are shown, and once they are accepted it is saved, also when the form was
 * left before the answer came. When what was refused goes by itself after all, with nothing
 * written since, the form closes as after any save. A save that sent nothing, for what had to be
 * asked first got no answer (leftAsItWas), stays open with its notice as it was, and says only
 * what became of the press.
 */
export function useSaving<F extends object, T>({
  store,
  find,
  first,
  fields,
  begun,
  page,
  reason,
  quiet = false,
  over = () => false,
  again,
  said,
  done,
}: {
  /** The store that keeps what waits. */
  store: Keeper;
  /** The thing with this id as it is on this phone. */
  find: (id: string) => T | null;
  /** The id of what the form opened with; null for a new one. */
  first: string | null;
  /** The form's words now, and as the writing began. */
  fields: F;
  begun: F;
  page: ScreenHandle;
  reason: (why: NotThere) => string;
  /** The form says something else as it opens. */
  quiet?: boolean;
  /** Whether the form has nothing more to do after such a refusal: it is left then. */
  over?: (why: NotThere, id: string) => boolean;
  /** Sends what waits under this id once more. */
  again: (id: string) => Promise<Saved<T>>;
  /** What is said once it is saved, in the account or here. */
  said: (saved: T) => string;
  /** It is saved: closes the form. */
  done: (saved: T) => void;
}) {
  const t = useT();
  const onceAccepted = useOnceAccepted();
  const [me] = useState(() => useAccount.getState().user?.id ?? null);
  const [id, setId] = useState(first);
  const [opened, setOpened] = useState(begun);
  /** The button whose save is under way. */
  const [doing, setDoing] = useState<string | null>(null);
  /** A save from this form was refused: what it has is what waits. */
  const [refused, setRefused] = useState(false);

  const own = useWhileSignedIn(useStore(store, (s) => s.waiting.find((w) => w.id === id)));
  const held = useAccount((s) => s.agreementRequired);
  // Its words follow the network (round 4, round 2: src/waiting/words.ts asNetworkIs).
  useOfflineNow();
  // Why what was saved is not in the account. It stays while it is sent again, with the button.
  const because = own ? whyNow(own.why, held) : null;
  const [why, setWhy] = useState(because);
  if (!doing && why !== because) setWhy(because);
  // It can only wait here, and the phone does not take it.
  const unkept = useNotKept(store) && Boolean(own);
  const told = why && toldReason(why, unkept);
  const [opening] = useState(() => (told && !quiet ? reason(told) : null));
  useAnnounced(opening);

  /** All that the form has is in the account by now: it closes. */
  const went = refused && !own && sameWords(fields, opened);
  const unkeptText: MessageKey | null =
    told === "notKept" || went ? null : own ? "waits.notKept" : "drafts.notKept";

  const busy = useRef(false);
  const finished = useRef(false);
  const tell = (saved: T) => {
    haptics.success();
    announceAfterClosing(said(saved));
  };
  const finish = (saved: T) => {
    finished.current = true;
    tell(saved);
    done(saved);
  };

  const save = async (of: string, run: (form: Form<F>) => Promise<Saved<T>>): Promise<void> => {
    // Once it is saved the form is closing: a press then saves nothing more.
    if (finished.current || busy.current) return;
    // The words are those of the member who opened the form.
    if (useAccount.getState().user?.id !== me) return;
    Keyboard.dismiss();
    busy.current = true;
    setDoing(of);
    const result = await run({ fields, opened, id });
    busy.current = false;
    setDoing(null);
    if (result.ok) {
      finish(result.value);
      return;
    }
    const { failure } = result;
    if (failure === "signed_out") return;
    haptics.error();
    if (over(failure, result.id)) {
      finished.current = true;
      return;
    }
    // It stands on this phone with these words: what is typed from now on is a change to them.
    setId(result.id);
    setOpened(fields);
    setRefused(true);
    if (leftAsItWas(result)) {
      // Nothing was sent: what had to be asked first got no answer, or was refused for too many
      // at once or a fault of the server (one that waits as gone from the account is asked for by
      // its id first: polish lane data, round 4). Its notice stays as it was; only the words of
      // the press say what became of it, never that it goes by itself (as on its page: useWaits).
      announceAfterClosing(t(pressReason(failure)));
    } else if (failure !== "notKept" || unkept) {
      // That the phone cannot keep it says itself, as it comes to stand there (NotKeptNotice).
      announceAfterClosing(reason(toldReason(failure, isUnkept(store))));
    }
    if (failure === "agreement") {
      page.keepPress();
      const onForm = () => void latest.current(of, run);
      onceAccepted(result.id, onForm, async () => {
        const sent = await again(result.id);
        if (sent.ok && !isWatched(result.id)) tell(sent.value);
      });
    }
  };
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  useEffect(() => {
    if (!went || busy.current || finished.current) return;
    const there = id && find(id);
    if (there) finish(there);
  });

  return {
    /** The member whose form it is. */
    me,
    id,
    opened,
    /** The words are put back to those of `opened` (Discard). */
    startFrom: setOpened,
    /** Why what is saved here under `id` is not in the account, as far as it is known. */
    why,
    /** What is said of that. */
    text: told ? reason(told) : "",
    /** The words of the form's NotKeptNotice; null where `text` has said so. */
    unkeptText,
    refused,
    doing,
    save,
    /** What the form has is saved on this phone, or just being saved: no draft of it is kept. */
    isSaved: () => finished.current || busy.current,
  };
}
