import { create } from "zustand";

import { newId } from "@/api/ids";
import {
  hasWords,
  NO_WORDS,
  storableSupportText,
  SUPPORT_FIELDS,
  type SupportField,
  type SupportWords,
} from "@/support/model";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

/**
 * The request being written to the support desk (1.4). It stays on this phone, letter by letter,
 * until the website has answered that it has it: leaving the page, closing the app or a lost
 * answer loses nothing. It is its writer's alone: `owner` says whose it is, and it leaves the
 * phone with the account (src/account/index.ts).
 */
type SupportState = {
  /** The member; null for somebody who is not logged in. */
  owner: string | null;
  typed: SupportWords;
  /**
   * What was sent last and had no good answer, under the id it was sent with (§7.13: `clientId`).
   * The same words go under the same id again, so a request whose answer was lost is filed once.
   */
  sent: { id: string; words: SupportWords } | null;
  write: (owner: string | null, change: Partial<SupportWords>) => void;
  /** These words are being sent: the id they go under. */
  send: (owner: string | null, words: SupportWords) => string;
  /** The website has the request with this id. What has been written since stays. */
  arrived: (id: string) => void;
};
type Request = Pick<SupportState, "typed" | "sent">;

const EMPTY = { owner: null, typed: NO_WORDS, sent: null };

const sameWords = (a: SupportWords, b: SupportWords, fields: readonly SupportField[]): boolean =>
  fields.every((field) => storableSupportText(a[field]) === storableSupportText(b[field]));

function cleanWords(v: unknown): SupportWords {
  const given = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const text = (field: SupportField) => (isText(given[field]) ? given[field] : "");
  return {
    name: text("name"),
    email: text("email"),
    subject: text("subject"),
    message: text("message"),
  };
}

function cleanRequest(v: unknown): Request {
  const { typed, sent } = (v ?? {}) as Record<string, unknown>;
  const last = sent as { id?: unknown; words?: unknown } | null | undefined;
  return {
    typed: cleanWords(typed),
    sent: last && isText(last.id) ? { id: last.id, words: cleanWords(last.words) } : null,
  };
}

/**
 * What is left of a request once the website has the one with this id: what was written since;
 * null for nothing. One that went under another id is left as it is.
 */
function leftOf<R extends Request>(request: R, id: string): R | null {
  const { typed, sent } = request;
  if (sent?.id !== id) return request;
  // A member's name and address are the account's, not typed here.
  return sameWords(typed, sent.words, ["subject", "message"]) ? null : { ...request, sent: null };
}

export const useSupport = create<SupportState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      write: (owner, change) =>
        set((s) => {
          const mine = s.owner === owner ? s : EMPTY;
          return { owner, typed: { ...mine.typed, ...change }, sent: mine.sent };
        }),
      send: (owner, words) => {
        const mine = get().owner === owner ? get() : EMPTY;
        if (mine.sent && sameWords(mine.sent.words, words, SUPPORT_FIELDS)) return mine.sent.id;
        const id = newId();
        set({ owner, typed: mine.typed, sent: { id, words } });
        return id;
      },
      arrived: (id) => set((s) => leftOf(s, id) ?? EMPTY),
    }),
    {
      name: "viafidei-support",
      version: 1,
      partialize: (s) => ({ owner: s.owner, typed: s.typed, sent: s.sent }),
      merge: (persisted, current) => {
        const { owner } = (persisted ?? {}) as { owner?: unknown };
        return { ...current, ...cleanRequest(persisted), owner: isText(owner) ? owner : null };
      },
    },
  ),
);

/**
 * `owner` logs in: what was begun here while nobody was logged in is theirs from now on. The name
 * and the address are their account's then.
 */
export function claimSupport(owner: string): void {
  changeKept(useSupport, (s) => {
    if (s.owner) return {};
    const typed = { ...cleanWords(s.typed), name: "", email: "" };
    return hasWords(typed) ? { owner, typed } : EMPTY;
  });
}

/** Logged out, deleted, another account: what was written leaves this phone. */
export function forgetSupport(): void {
  changeKept(useSupport, () => EMPTY);
}

/**
 * What `owner` wrote and has not sent, as plain JSON for their shelf; null when there is none. It
 * stands under `drafts`, by form, as what the other stores give: the shelf looks there for words
 * that another form has the place of.
 */
export function takeUnsentSupport(owner: string): unknown {
  const { owner: whose, typed, sent } = useSupport.getState();
  return whose === owner && hasWords(typed) ? { drafts: { request: { typed, sent } } } : null;
}

/** Such a part once the website has the request with this id: null when nothing of it is left. */
export function unsentWithout(part: unknown, id: string): unknown {
  const { drafts } = (part ?? {}) as { drafts?: { request?: unknown } | null };
  const request = cleanRequest(drafts?.request);
  const left = leftOf(request, id);
  if (left === request) return part;
  return left && { drafts: { request: left } };
}

/**
 * Puts such a part in again for `owner`, with the id it was sent under; a request that they have
 * begun here meanwhile stands.
 */
export function giveBackSupport(owner: string, part: unknown): void {
  const { drafts } = (part ?? {}) as { drafts?: { request?: unknown } | null };
  const { typed, sent } = cleanRequest(drafts?.request);
  if (!hasWords(typed)) return;
  useSupport.setState((s) =>
    s.owner === owner && hasWords(s.typed) ? {} : { owner, typed, sent },
  );
}
