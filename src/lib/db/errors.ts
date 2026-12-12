/**
 * What a database error means when two requests cross: the second one finds the key taken,
 * the row gone, or the row it points to gone. None of these is a fault to report, so the
 * data functions answer them in their own words.
 */
import { Prisma } from "@prisma/client";

function knownCode(error: unknown): string | null {
  return error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
}

/** Another request has just used this key. */
export const isUniqueViolation = (error: unknown): boolean => knownCode(error) === "P2002";

/** The row to change has been deleted since it was read. */
export const isRowGone = (error: unknown): boolean => knownCode(error) === "P2025";

/** The row this one points to has been deleted since it was read. */
export const isReferenceGone = (error: unknown): boolean => knownCode(error) === "P2003";
