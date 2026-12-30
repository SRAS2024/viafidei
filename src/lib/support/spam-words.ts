/**
 * Everything the Support area says about Spam, in one place: the question
 * before a move, what happened after one, and why a ticket cannot be moved.
 * `who` is who the ticket names (`blockedWords`), or null when it names
 * nobody who can be blocked. No imports, so the button (a Client Component)
 * and the server say the same.
 */

/** "V12" from "#V12": how a label is said on its own. */
export function spokenLabel(label: string): string {
  return label.replace(/^#/, "");
}

/** "are" for two contacts named together, "is" for one. */
function be(who: string): string {
  return who.includes(" and ") ? "are" : "is";
}

export function spamQuestion(label: string): string {
  return `Move ${label} to Spam?`;
}

export function spamConsequence(label: string, who: string | null): string {
  const free = `The number ${spokenLabel(label)} becomes free.`;
  return who === null
    ? `It names no email address and no account, so nobody is blocked. ${free}`
    : `Messages from ${who} will no longer reach Support. ${free}`;
}

export function movedToSpam(spamLabel: string, who: string | null): string {
  return `Moved to Spam as ${spamLabel}. ${who === null ? "Nobody is blocked." : `${sentenceStart(who)} ${be(who)} blocked.`}`;
}

export function takenOutOfSpam(label: string, who: string | null, stillBlocked: boolean): string {
  const moved = `Taken out of Spam. It is ${label} now.`;
  if (who === null) return moved;
  return stillBlocked
    ? `${moved} ${sentenceStart(who)} ${be(who)} still blocked, because another ticket of theirs is in Spam.`
    : `${moved} ${sentenceStart(who)} ${be(who)} no longer blocked.`;
}

/** The line at the top of a ticket that is in Spam. */
export function inSpamNotice(who: string | null): string {
  return who === null
    ? "This ticket is in Spam. It can be read, not answered. Choose Not spam to take it out."
    : `This ticket is in Spam. Messages from ${who} do not reach Support. It can be read, not answered. Choose Not spam to take it out and let them write again.`;
}

/** The line at the top of a ticket that is not in Spam, when what its sender writes is dropped all the same. */
export function blockedElsewhereNotice(who: string): string {
  return `Messages from ${who} do not reach Support, because another ticket of theirs is in Spam.`;
}

/** An address keeps its small first letter; words get a capital. */
function sentenceStart(who: string): string {
  return who.startsWith("anyone") ? `Anyone${who.slice("anyone".length)}` : who;
}
