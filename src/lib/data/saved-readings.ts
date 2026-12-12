import { prisma } from "../db/client";
import { accountGone } from "../db/member";

/** The identity of a saved reading: the day, the Church, and the Mass / variant ("" for none). */
export interface SavedReadingKey {
  userId: string;
  date: Date;
  church: string;
  mass: string;
  variant: string;
}

const keyWhere = (key: SavedReadingKey) => ({
  userId_date_church_mass_variant: {
    userId: key.userId,
    date: key.date,
    church: key.church,
    mass: key.mass,
    variant: key.variant,
  },
});

/** Save a reading, or bring the title of the one already saved up to date. */
export function saveReading(key: SavedReadingKey, title: string) {
  return prisma.userSavedReading
    .upsert({
      where: keyWhere(key),
      create: { ...key, title },
      update: { title },
    })
    .catch(accountGone);
}

/** Remove a saved reading; nothing happens when it was not saved. */
export async function unsaveReading(key: SavedReadingKey): Promise<void> {
  await prisma.userSavedReading.deleteMany({
    where: {
      userId: key.userId,
      date: key.date,
      church: key.church,
      mass: key.mass,
      variant: key.variant,
    },
  });
}

/** One page of the member's saved readings, newest saved first. */
export async function listSavedReadings(userId: string, options: { take: number; skip: number }) {
  const [rows, total] = await Promise.all([
    prisma.userSavedReading.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: options.take,
      skip: options.skip,
    }),
    prisma.userSavedReading.count({ where: { userId } }),
  ]);
  return { rows, total };
}
