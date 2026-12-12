/**
 * Which version of a member's writing a change was made on.
 *
 * An entry or a goal can be open on a phone and in a browser at once, or wait on a phone that
 * has no internet, and what is saved last must not take the place of newer words that its
 * writer has never seen. So a change can say the `updatedAt` of the version it was made on
 * (`baseUpdatedAt`, on the website and in the apps' API), and is turned down when there is a
 * newer one by then. Both are looked at while the row is held, so nothing gets in between.
 */
import { z } from "zod";

type Version = { updatedAt: Date };

/** The time of a version as an answer gave it. */
export const versionTime = z
  .string({ message: "Expected the updatedAt of the version this change was made on." })
  .datetime("Expected the updatedAt of the version this change was made on.")
  .transform((at) => new Date(at));

/**
 * The time a change is kept with: now, but always later than the versions before it. That is
 * how a newer one is told, also where two come in one thousandth of a second, or where the
 * server's clock was put back between them.
 */
export function changedAt(...before: Version[]): Date {
  return new Date(Math.max(Date.now(), ...before.map((row) => row.updatedAt.getTime() + 1)));
}

/** Whether `stored` is a later version than the one a change was made on. */
export function isNewer(stored: Version, base: Date): boolean {
  return stored.updatedAt.getTime() > base.getTime();
}
