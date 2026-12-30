import Link from "next/link";
import type { Prisma, AdminWorkerLogSeverity } from "@prisma/client";

import { requireAdminPage } from "@/lib/admin/guard";
import { prisma } from "@/lib/db/client";

export const metadata = { title: "Worker log" };
export const dynamic = "force-dynamic";

const LEVEL_COLORS: Record<string, string> = {
  DEBUG: "bg-slate-100 text-slate-700",
  INFO: "bg-blue-100 text-blue-800",
  WARN: "bg-amber-100 text-amber-800",
  ERROR: "bg-rose-100 text-rose-800",
  CRITICAL: "bg-rose-200 text-rose-900",
};

export default async function AdminWorkerLogPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; step?: string; passId?: string }>;
}) {
  await requireAdminPage("system.read");

  const { level, step, passId } = await searchParams;

  const where: Prisma.AdminWorkerLogWhereInput = {
    ...(level ? { severity: level.toUpperCase() as AdminWorkerLogSeverity } : {}),
    ...(step ? { eventName: { contains: step, mode: "insensitive" } } : {}),
    ...(passId ? { passId } : {}),
  };

  const logs = await prisma.adminWorkerLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 250,
  });

  return (
    <div className="space-y-6">
      <header className="admin__page-head">
        <div>
          <h1 className="admin__title">Worker log</h1>
          <p className="mt-1 text-ink-soft">
            Last {logs.length} entries. Filter via{" "}
            <code className="px-1 py-0.5 bg-ink/5 rounded">?level=warn</code>,{" "}
            <code className="px-1 py-0.5 bg-ink/5 rounded">?step=publish</code> or{" "}
            <code className="px-1 py-0.5 bg-ink/5 rounded">?passId=…</code>. Each row records the
            runtime that executed it — the Admin Worker itself runs on the operator&apos;s MacBook.
          </p>
        </div>
        <Link className="text-sm text-ink underline" href="/admin/logs">
          All logs
        </Link>
      </header>

      <div className="space-y-1">
        {logs.length === 0 ? (
          <p className="rounded border border-ink/15 bg-paper p-6 text-center text-ink-soft">
            No Admin Worker logs match the current filter.
          </p>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="rounded border border-ink/15 bg-paper p-3 text-sm"
              data-level={log.severity}
            >
              <div className="flex items-baseline gap-3">
                <span
                  className={`rounded px-2 py-0.5 text-[0.85rem] ${LEVEL_COLORS[log.severity] ?? "bg-ink/5"}`}
                >
                  {log.severity}
                </span>
                <span className="font-medium text-ink">{log.eventName}</span>
                <span className="text-ink-soft">
                  {log.category}
                  {log.contentType ? ` · ${log.contentType}` : ""}
                </span>
                <span className="ml-auto text-[0.85rem] text-ink-soft">
                  {log.createdAt.toISOString()}
                </span>
              </div>
              <p className="mt-1 text-ink">{log.message}</p>
              <div className="mt-1 flex flex-wrap gap-3 text-[0.85rem] text-ink-soft">
                <span>
                  executed by:{" "}
                  {(log.safeMetadata as { executedBy?: string } | null)?.executedBy ?? "unrecorded"}
                </span>
                {log.sourceHost && <span>host: {log.sourceHost}</span>}
                {log.sourceUrl && (
                  <a className="text-ink underline break-all" href={log.sourceUrl}>
                    {log.sourceUrl}
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
