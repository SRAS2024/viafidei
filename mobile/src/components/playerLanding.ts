/**
 * 1.5 round 7 (lane polish, iOS final F5): the Now praying bar opens its prayer's page at the
 * player. The bar asks for it as it opens the page (`askToLandOnPlayer`); the page that comes in
 * front then puts the screen reader on that prayer's Pray along box, in its heading's place, once
 * the box has been brought into view (Screen, landing.ts), instead of on the page's title, which
 * stood far above the player, off screen, when the page had been left scrolled to it. Each Pray
 * along box is one of its page's anchors under `playerAnchor(key)` (PrayAlongBox).
 */

/** How long an ask waits for its page to come in front (ms). */
export const PLAYER_LANDING_MS = 3000;

let asked: { key: string; at: number } | null = null;

/** The anchor a Pray along box is found by on its page: one per prayer (its target's key). */
export const playerAnchor = (key: string): string => `player:${key}`;

/** The next page that comes in front is opened at the player of the prayer `key`. */
export function askToLandOnPlayer(key: string): void {
  asked = { key, at: Date.now() };
}

/** The prayer whose player the page coming in front is asked to open at; null when none is. */
export function playerLandingAsked(): string | null {
  if (asked && Date.now() - asked.at > PLAYER_LANDING_MS) asked = null;
  return asked?.key ?? null;
}

/** The ask has been taken by the page that came: no later page is opened at a player. */
export function playerLandingTaken(): void {
  asked = null;
}
