/**
 * A member's writes that meet the deletion of their own account.
 *
 * Deleting an account takes the member's row and then everything that hangs from it. A
 * change that takes the same row first is either done before the deletion, and goes with
 * it, or finds no account; and the two never wait for each other in a circle, which the
 * database would end with an error for one of them.
 */
import type { Prisma } from "@prisma/client";

import { prisma } from "./client";
import { isReferenceGone, isRowGone } from "./errors";

/**
 * The account was deleted while a request of its member was on the way, and nothing of that
 * request was kept. The apps hear that their token is no longer valid (api-v1/http.ts), the
 * website that the login has ended (http/member-route.ts).
 */
export class AccountGoneError extends Error {
  constructor() {
    super("the account no longer exists");
    this.name = "AccountGoneError";
  }
}

/**
 * Change what a member already has, in one transaction that holds their row from the start.
 * Their other requests go on meanwhile; with `oneAtATime`, those that ask for it too follow
 * one another, for work that looks at what there is before it adds to it.
 */
export function withMember<T>(
  userId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  { oneAtATime = false }: { oneAtATime?: boolean } = {},
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const member = oneAtATime
      ? await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`
      : await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User" WHERE "id" = ${userId} FOR KEY SHARE`;
    if (member.length === 0) throw new AccountGoneError();
    return work(tx);
  });
}

/**
 * For the `catch` of a write that needs the member's row and no other: one that changes that
 * row, or adds a row that points to it and to nothing else. (Such a write waits for a
 * deletion under way by itself.) What it misses can only be the account.
 */
export function accountGone(error: unknown): never {
  throw isReferenceGone(error) || isRowGone(error) ? new AccountGoneError() : error;
}
