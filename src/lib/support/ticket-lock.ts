import type { Prisma, SupportTicket } from "@prisma/client";

/** The ticket, held until the transaction ends. */
export async function lockTicket(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<SupportTicket | null> {
  await tx.$queryRaw`SELECT "id" FROM "SupportTicket" WHERE "id" = ${id} FOR UPDATE`;
  return tx.supportTicket.findUnique({ where: { id } });
}
