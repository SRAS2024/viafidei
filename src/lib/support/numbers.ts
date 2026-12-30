import type { Prisma } from "@prisma/client";

/**
 * The number a new ticket gets. A move to Spam sets a number free; the next new ticket takes
 * the lowest free one, and only without any the next of the count. Numbers that go with
 * retention or a deleted account are never used again, and Spam numbers never twice.
 *
 * Always inside the transaction that writes the ticket: if that is rolled back, the free
 * number it took is free again. Free numbers were once drawn from the count, so they can never
 * meet its next value.
 */

type Tx = Prisma.TransactionClient;

export async function takeTicketNumber(tx: Tx): Promise<number> {
  // SKIP LOCKED: two requests in one moment take two different numbers, without waiting.
  const freed = await tx.$queryRaw<Array<{ number: number }>>`
    WITH "lowest" AS MATERIALIZED (
      SELECT "number" FROM "SupportFreedNumber"
      ORDER BY "number" LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "SupportFreedNumber" USING "lowest"
    WHERE "SupportFreedNumber"."number" = "lowest"."number"
    RETURNING "SupportFreedNumber"."number"`;
  if (freed[0] !== undefined) return freed[0].number;
  const next = await tx.$queryRaw<Array<{ number: number }>>`
    SELECT nextval('"SupportTicket_number_seq"')::int AS "number"`;
  return next[0]!.number;
}

export async function takeSpamNumber(tx: Tx): Promise<number> {
  const next = await tx.$queryRaw<Array<{ number: number }>>`
    SELECT nextval('"SupportTicket_spamNumber_seq"')::int AS "number"`;
  return next[0]!.number;
}

export async function freeTicketNumber(tx: Tx, number: number, now: Date): Promise<void> {
  await tx.supportFreedNumber.create({ data: { number, freedAt: now } });
}
