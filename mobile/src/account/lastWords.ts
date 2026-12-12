/**
 * The forms that are open with words the phone may not have yet: what is typed is kept once
 * typing rests (src/components/Draft.tsx), and a login can end before that, by the member's own
 * press or by the server's answer to something else. Ending it here asks each form first
 * (src/account/door.ts), while the member whose words they are is still the one signed in.
 */
const forms = new Set<() => void>();

/** A form is open; `keep` puts its words into the phone's store. The answer says it has closed. */
export function formOpened(keep: () => void): () => void {
  forms.add(keep);
  return () => void forms.delete(keep);
}

/** Whether one is open: the phone's stores may not have its words yet. */
export const aFormIsOpen = (): boolean => forms.size > 0;

/** Every open form's words are in the phone's stores from here on. */
export function keepLastWords(): void {
  for (const keep of [...forms]) keep();
}
