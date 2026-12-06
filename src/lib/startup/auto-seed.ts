/**
 * Startup tasks for the checklist-first system.
 *
 * On boot, the app verifies required database tables exist, stores the current Via Fidei
 * Agreement version's rows if they are missing, and then seeds the AuthoritySource
 * registry + master checklists (idempotent). Nothing else runs at startup — the worker is
 * a separate process.
 */

import { prisma } from "../db/client";
import { checkRequiredTables } from "../db/tables";
import { ensureAgreementVersionStored } from "../legal/acceptance";
import { AGREEMENT_VERSION } from "../legal/agreement";
import { logger } from "../observability/logger";
import { ensureAccountEmailTables } from "./ensure-email-tables";
import { seedChecklistFirst } from "../checklist/seed";

let scheduled = false;

async function isDbReachable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function runStartupTasks(): Promise<void> {
  if (scheduled) return;
  scheduled = true;
  if (!(await isDbReachable())) {
    logger.warn("startup.db_unreachable", { skipping: "all-startup-tasks" });
    return;
  }
  try {
    await checkRequiredTables();
  } catch (err) {
    logger.error("startup.required_tables_check_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return;
  }
  await ensureAccountEmailTables().catch((err) => {
    logger.warn("startup.account_email_tables_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  });
  // The current Agreement's words, stored on every start (docs/legal/implementation.md §2)
  // and not only at its first acceptance: whether an earlier acceptance still counts reads
  // each version's stored row, so a version must be on record even if no one accepts it.
  // A row holding other words is logged as critical by the call itself.
  try {
    if (await ensureAgreementVersionStored(prisma)) {
      logger.info("startup.agreement_version_stored", { version: AGREEMENT_VERSION });
    }
  } catch (err) {
    logger.warn("startup.agreement_version_store_failed", {
      version: AGREEMENT_VERSION,
      error: err instanceof Error ? err.message : String(err),
    });
  }
  try {
    const result = await seedChecklistFirst(prisma);
    logger.info("startup.checklist_seeded", { ...result });
  } catch (err) {
    logger.warn("startup.checklist_seed_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
