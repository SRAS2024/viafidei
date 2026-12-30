/**
 * Copies Via Fidei's support tickets from the Averentium Console's database into Via Fidei's,
 * and opens Via Fidei's own desk (src/lib/support/import-console.ts, docs/support.md).
 *
 *   CONSOLE_HANDOVER_URL=https://.../api/handover/v1 MAILROOM_SECRET=... DATABASE_URL=... \
 *     npx tsx scripts/support/import-console-tickets.ts
 *   CONSOLE_DATABASE_URL=... in their place, where the console's database can be reached
 *   ... --apply     really copy (without it nothing is changed and the same counts are shown)
 *   ... --open      only open the desk, copying nothing: for a database whose tickets were never
 *                   in the console (a developer's own)
 *
 * Prints counts only: no name, no address, no word anybody wrote. Safe to run twice.
 */
import { PrismaClient } from "@prisma/client";
import {
  applyImport,
  askConsole,
  previewImport,
  readConsole,
  type ImportReport,
} from "../../src/lib/support/import-console";

const LABELS: Record<Exclude<keyof ImportReport, "deskOpened">, string> = {
  found: "Via Fidei tickets in the console",
  copied: "Tickets copied",
  copiedInSpam: "  of those, in Spam",
  alreadyHere: "Tickets that were here already",
  accountDeleted: "Tickets left behind: their member's account is deleted",
  renumbered: "Tickets given a new number: theirs was taken here",
  items: "Messages, replies, notes and events copied with them",
  lateItems: "New entries added to tickets that were here already",
  blocks: "Blocked contacts",
  freedNumbers: "Free ticket numbers",
  requestsRemembered: "Requests remembered, so none is filed twice",
};

/** An error's own words can quote a row, so only its kind is shown. */
function kindOf(error: unknown): string {
  if (error === null || typeof error !== "object") return "unknown";
  const { name, code } = error as { name?: string; code?: string };
  return [name, code].filter(Boolean).join(" ") || "unknown";
}

async function main(): Promise<number> {
  const flags = process.argv.slice(2);
  const unknown = flags.filter((flag) => flag !== "--apply" && flag !== "--open");
  if (unknown.length > 0) {
    console.error(`Not an option: ${unknown.join(", ")}`);
    return 2;
  }
  const db = new PrismaClient();
  if (flags.includes("--open")) {
    try {
      await db.supportDesk.createMany({ data: [{ id: "desk" }], skipDuplicates: true });
      console.log("The desk is open. Nothing was copied.");
      return 0;
    } finally {
      await db.$disconnect();
    }
  }
  const handover = process.env.CONSOLE_HANDOVER_URL;
  const url = process.env.CONSOLE_DATABASE_URL;
  if ((!url && !(handover && process.env.MAILROOM_SECRET)) || !process.env.DATABASE_URL) {
    console.error(
      "Set DATABASE_URL (Via Fidei's), and CONSOLE_HANDOVER_URL with MAILROOM_SECRET or CONSOLE_DATABASE_URL.",
    );
    return 2;
  }
  if (url === process.env.DATABASE_URL) {
    console.error("CONSOLE_DATABASE_URL and DATABASE_URL are the same database.");
    return 2;
  }
  const apply = flags.includes("--apply");
  const source = url ? new PrismaClient({ datasourceUrl: url }) : null;
  try {
    const data =
      source === null
        ? await askConsole(handover!, process.env.MAILROOM_SECRET!)
        : await readConsole(source);
    const report = apply ? await applyImport(db, data) : await previewImport(db, data);
    console.log(apply ? "Copied." : "Dry run: nothing was changed. This is what --apply would do.");
    for (const [key, label] of Object.entries(LABELS)) {
      console.log(`${label}: ${report[key as keyof typeof LABELS]}`);
    }
    console.log(
      report.deskOpened ? "The desk opens with this copy." : "The desk was open already.",
    );
    return 0;
  } catch (error) {
    console.error(`Nothing was copied: ${kindOf(error)}`);
    return 1;
  } finally {
    await Promise.all([source?.$disconnect(), db.$disconnect()]);
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`Failed: ${kindOf(error)}`);
    process.exit(1);
  },
);
