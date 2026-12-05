/**
 * Admin Worker report generator. Two report types:
 *
 *   1. Developer Audit PDF — operator-triggered from the diagnostics
 *      card; periods are LAST_24_HOURS, LAST_7_DAYS, LAST_30_DAYS.
 *   2. Monthly Admin Worker Report PDF — sent on the last day of every
 *      month to ADMIN_EMAIL with the full 30-day log split into daily
 *      sections.
 *
 * Both reports redact secrets (passwords, API keys, session secrets,
 * tokens, cookies, authorization headers, full database URLs, private
 * env-var values) and KEEP useful debugging data (worker ID, source
 * host, content type, job kind, timestamps, route paths, diagnostic
 * status, failure category).
 */

import type { AdminDeveloperReportPeriod, PrismaClient } from "@prisma/client";

import { listAdminWorkerLogs } from "./logs";
import { listRecentPasses } from "./passes";
import { runAdminWorkerDiagnostics, summarizeRatings } from "./diagnostics";
import { collectIntelligenceLabData, type IntelligenceLabData } from "./intelligence-lab-store";
import { collectSkillCapabilityData, type SkillCapabilityData } from "./skills";
import { readSelfMaintenanceSummary, type SelfMaintenanceSummary } from "./operational-summary";

const SECRET_KEYS = [
  "password",
  "apikey",
  "api_key",
  "session_secret",
  "sessionsecret",
  "token",
  "cookie",
  "authorization",
  "database_url",
];

export function redactSecrets(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === "string") {
    return SECRET_KEYS.some((k) => value.toLowerCase().includes(k)) ? "[REDACTED]" : value;
  }
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const isSecret = SECRET_KEYS.some((s) => k.toLowerCase().includes(s));
      out[k] = isSecret ? "[REDACTED]" : redactSecrets(v);
    }
    return out;
  }
  return value;
}

export function periodToSince(period: AdminDeveloperReportPeriod): Date {
  const now = Date.now();
  switch (period) {
    case "LAST_24_HOURS":
      return new Date(now - 24 * 60 * 60 * 1000);
    case "LAST_7_DAYS":
      return new Date(now - 7 * 24 * 60 * 60 * 1000);
    case "LAST_30_DAYS":
      return new Date(now - 30 * 24 * 60 * 60 * 1000);
  }
}

export interface DeveloperAuditData {
  generatedAt: Date;
  period: AdminDeveloperReportPeriod;
  diagnosticsResults: Awaited<ReturnType<typeof runAdminWorkerDiagnostics>>;
  diagnosticsSummary: ReturnType<typeof summarizeRatings>;
  recentPasses: Awaited<ReturnType<typeof listRecentPasses>>;
  workerLogs: Awaited<ReturnType<typeof listAdminWorkerLogs>>;
  // Spec §19 — the audit must now include brain decisions, mission
  // plans, pipeline stage history, content goal progress, growth
  // snapshots, source coverage, source reputation, memory rows,
  // repair plans, security actions, post-publish verifications.
  brainDecisions: Array<{
    id: string;
    createdAt: Date;
    chosenAction: string;
    missionStage: string | null;
    contentType: string | null;
    confidence: number;
    riskScore: number;
    reason: string | null;
    brainExplanation: string | null;
    brainFailure: string | null;
  }>;
  pipelineStages: Array<{
    id: string;
    pipelineKey: string | null;
    stageName: string;
    status: string;
    contentType: string | null;
    failureReason: string | null;
    createdAt: Date;
  }>;
  contentGoals: Array<{
    contentType: string;
    minimumTarget: number;
    desiredTarget: number;
    canonicalMax: number | null;
    currentValidCount: number;
    gapCount: number;
    status: string;
  }>;
  growthSnapshots: Array<{
    contentType: string;
    status: string;
    gap: number;
    growth24h: number;
    growth7d: number;
    recommendation: string | null;
    createdAt: Date;
  }>;
  sourceCoverage: Array<{
    contentType: string;
    coverageScore: number;
    blockedByCoverage: boolean;
    blockReason: string | null;
  }>;
  sourceReputation: Array<{
    sourceHost: string;
    contentType: string | null;
    reputationTier: string;
    publicPublishRate: number;
    qaPassRate: number;
    fetchSuccessRate: number;
    paused: boolean;
  }>;
  recentMemory: Array<{
    memoryType: string;
    memoryKey: string;
    confidence: number;
    successCount: number;
    failureCount: number;
    lastUsedAt: Date | null;
  }>;
  repairPlans: Array<{
    id: string;
    kind: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    finalResult: string | null;
    createdAt: Date;
  }>;
  postPublishVerifications: Array<{
    contentType: string;
    contentId: string;
    slug: string;
    result: string;
    errorMessage: string | null;
    createdAt: Date;
  }>;
  /** Python brain diagnostics (availability, latency, learning, etc.). */
  pythonBrainDiagnostics: {
    totalCalls: number;
    okCalls: number;
    failedCalls: number;
    avgLatencyMs: number;
    avgConfidence: number;
    avgRisk: number;
    safeToAutoExecuteRate: number;
    selectActionCalls: number;
    learningEvents: number;
    strategyMemoryRows: number;
    degradedEvents: number;
    finalBrain: string;
    byOp: Array<{ op: string; count: number }>;
  };
  /** Spec: durable rollback ledger for the audit period. */
  rollbackLedger: Array<{
    contentType: string | null;
    slug: string | null;
    previousPublicState: string;
    failedVerificationReason: string | null;
    rollbackAction: string;
    rollbackResult: string;
    humanReviewCreated: boolean;
    restorable: boolean;
    createdAt: Date;
  }>;
  /** Spec §3 + §15: strict-QA results for the audit period. */
  strictQAResults: Array<{
    id: string;
    contentType: string;
    status: string;
    finalScore: number;
    blockingReasons: string[];
    createdAt: Date;
  }>;
  /** Spec §4 + §15: ContentQualityScore rows for the audit period. */
  qualityScores: Array<{
    id: string;
    contentType: string;
    contentId: string;
    finalScore: number;
    threshold: number;
    passed: boolean;
    failedDimensions: string[];
    createdAt: Date;
  }>;
  /** Spec §1 + §15: structured-block creation activity. */
  structuredBlockStats: {
    total: number;
    rejected: number;
    perType: Array<{ blockType: string; count: number }>;
  };
  /** Spec §17: per-content-type growth execution funnel. */
  contentFunnel: Array<{
    contentType: string;
    candidatesDiscovered: number;
    packageArtifactsCreated: number;
    strictQAPasses: number;
    publishedItems: number;
    postPublishPasses: number;
    firstEmptyStage: string | null;
  }>;
  currentBlockers: string[];
  /** Spec §7 + §450: rejected alternative actions the brain considered. */
  rejectedAlternatives: Array<{
    decisionId: string | null;
    missionStage: string;
    actionType: string;
    actionScore: number;
    rejectedReason: string;
    createdAt: Date;
  }>;
  /** Spec §23-45 + §451: reasoning graph edges for the audit period. */
  reasoningGraph: Array<{
    contentType: string | null;
    fromNodeType: string;
    toNodeType: string;
    relation: string;
    explanation: string;
    createdAt: Date;
  }>;
  /** Spec §15: live "why no content growth" diagnostic snapshot. */
  whyNoGrowth: {
    blocker: string;
    blockerExplanation: string;
    exactTable: string;
    nextAutomaticRepair: string | null;
    nextWorkerDecision: string;
    checks: Array<{ stage: string; ok: boolean; count: number; detail: string }>;
  } | null;
  /** The worker's own requests — what it believes it needs to be better,
   *  smarter, and more capable. Generated by self-inspection + schema/UI/code
   *  awareness; rendered as the "Worker Requests" section at the END of the
   *  developer report (spec: "worker request section ... at the end"). */
  workerRequests: Array<{
    kind: string;
    title: string;
    detail: string;
    severity: string;
    occurrences: number;
    source: string | null;
  }>;
  /** The worker's own maintenance state, read from what the sweep already
   *  persisted (two indexed queries — never re-sensed, and never able to
   *  trigger a repair from a report). Rendered as the "Self-maintenance"
   *  section. Optional so a partial fixture still typechecks; null when the
   *  read failed. */
  selfMaintenance?: SelfMaintenanceSummary | null;
  /** Intelligence Laboratory summary (spec: "The Developer Audit report should
   *  include a major Intelligence Laboratory section"): top root causes, active
   *  hypotheses, proof packets + failed proofs, logic-rule failures, strategy
   *  tournaments, benchmark/version changes, capability proposals, adversarial
   *  weaknesses, architecture integrity, and the highest-leverage next change. */
  intelligenceLab: IntelligenceLabData;
  /** Certified Admin Skill Runtime summary (spec: "Worker Capability Report"):
   *  final-brain availability, certified vs missing skills, coverage by content
   *  type, recent skill executions, and whether autonomous publishing is safe. */
  skillRuntime: SkillCapabilityData;
  /** System/code-update version memory: recent recorded builds + the change
   *  summary between them (spec bullet 4). */
  codeVersions: Array<{
    versionLabel: string;
    sha: string | null;
    changedSummary: string | null;
    fileCount: number;
    routeCount: number;
    prismaModelCount: number;
    capturedAt: Date;
  }>;
  /** Open (unresolved) worker escalations that paged the admin (spec bullets
   *  5-8): what was detected, severity, occurrences, and email delivery. */
  openEscalations: Array<{
    kind: string;
    severity: string;
    contentType: string | null;
    detail: string;
    occurrences: number;
    emailDelivery: string | null;
    emailSentAt: Date | null;
    createdAt: Date;
  }>;
}

export async function collectDeveloperAuditData(
  prisma: PrismaClient,
  period: AdminDeveloperReportPeriod,
): Promise<DeveloperAuditData> {
  const since = periodToSince(period);
  const [
    diagnosticsResults,
    recentPasses,
    workerLogs,
    brainDecisionsRaw,
    pipelineStagesRaw,
    contentGoalsRaw,
    growthSnapshotsRaw,
    sourceCoverageRaw,
    sourceReputationRaw,
    recentMemoryRaw,
    repairPlansRaw,
    postPublishVerificationsRaw,
    rollbackLedgerRaw,
    strictQAResultsRaw,
    qualityScoresRaw,
    sourceBlocksRaw,
    sourceBlocksByType,
    blockerState,
  ] = await Promise.all([
    runAdminWorkerDiagnostics(prisma),
    listRecentPasses(prisma, { limit: 100 }),
    listAdminWorkerLogs(prisma, { since, limit: 1000 }),
    // Spec §19: brain decisions
    prisma.adminWorkerDecision
      .findMany({
        where: { createdAt: { gte: since }, decisionType: "brain_pass" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          createdAt: true,
          chosenAction: true,
          missionStage: true,
          contentType: true,
          confidence: true,
          riskScore: true,
          reason: true,
          brainExplanation: true,
          brainFailure: true,
        },
      })
      .catch(() => []),
    // Spec §19: pipeline stage history
    prisma.adminWorkerPipelineStage
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          id: true,
          pipelineKey: true,
          stageName: true,
          status: true,
          contentType: true,
          failureReason: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    // Spec §19: content goal progress
    prisma.contentGoal
      .findMany({
        orderBy: [{ gapCount: "desc" }, { priority: "asc" }],
      })
      .catch(() => []),
    // Spec §19: growth snapshots
    prisma.adminWorkerGrowthSnapshot
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    // Spec §19: source coverage
    prisma.adminWorkerSourceCoverage
      .findMany({ orderBy: [{ blockedByCoverage: "desc" }, { coverageScore: "asc" }] })
      .catch(() => []),
    // Spec §19: source reputation
    prisma.adminWorkerSourceReputation
      .findMany({
        orderBy: [{ reputationTier: "asc" }, { contentBuildSuccessRate: "desc" }],
        take: 200,
      })
      .catch(() => []),
    // Spec §19: memory changes (recently used)
    prisma.adminWorkerMemory
      .findMany({
        orderBy: [{ lastUsedAt: "desc" }, { confidence: "desc" }],
        take: 100,
      })
      .catch(() => []),
    // Spec §19: repair plans
    prisma.adminWorkerRepairPlan
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    // Spec §19: post-publish verification logs
    prisma.postPublishVerification
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    // Durable rollback ledger. Wrapped so a missing delegate (partial
    // test mock) yields [] instead of throwing during audit assembly.
    (async () => {
      try {
        return await prisma.adminWorkerRollbackLedger.findMany({
          where: { createdAt: { gte: since } },
          orderBy: { createdAt: "desc" },
          take: 200,
          select: {
            contentType: true,
            slug: true,
            previousPublicState: true,
            failedVerificationReason: true,
            rollbackAction: true,
            rollbackResult: true,
            humanReviewCreated: true,
            restorable: true,
            createdAt: true,
          },
        });
      } catch {
        return [];
      }
    })(),
    // Spec §3 follow-up: strict-QA results
    prisma.adminWorkerStrictQAResult
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          id: true,
          contentType: true,
          status: true,
          finalScore: true,
          blockingReasons: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    // Spec §4 follow-up: ContentQualityScore rows
    prisma.contentQualityScore
      .findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          id: true,
          contentType: true,
          contentId: true,
          finalScore: true,
          threshold: true,
          passed: true,
          failedDimensions: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    // Spec §1 follow-up: structured-block totals
    prisma.adminWorkerSourceBlock.count({ where: { createdAt: { gte: since } } }).catch(() => 0),
    prisma.adminWorkerSourceBlock
      .groupBy({
        by: ["blockType"],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      })
      .catch(() => [] as Array<{ blockType: string; _count: { _all: number } }>),
    // Spec §19: current blockers (from AdminWorkerState)
    prisma.adminWorkerState
      .findUnique({ where: { id: "singleton" }, select: { currentBlocker: true } })
      .catch(() => null),
  ]);

  // Compute rejected-block count separately so groupBy stays simple.
  const rejectedBlockCount = await prisma.adminWorkerSourceBlock
    .count({ where: { createdAt: { gte: since }, isRejected: true } })
    .catch(() => 0);

  // Spec §7 + §23-45: rejected alternative actions + reasoning graph
  // edges for the period (the durable, queryable form of the brain's
  // reasoning). safeList tolerates a missing model on a partial client
  // so the audit never crashes on optional data.
  const safeList = async <T>(fn: () => Promise<T[]>): Promise<T[]> => {
    try {
      return await fn();
    } catch {
      return [];
    }
  };
  const [rejectedAlternativesRaw, reasoningGraphRaw] = await Promise.all([
    safeList(() =>
      prisma.adminWorkerActionScore.findMany({
        where: { createdAt: { gte: since }, selected: false },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          decisionId: true,
          missionStage: true,
          actionType: true,
          actionScore: true,
          rejectedReason: true,
          createdAt: true,
        },
      }),
    ),
    safeList(() =>
      prisma.adminWorkerReasoningGraph.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          contentType: true,
          fromNodeType: true,
          toNodeType: true,
          relation: true,
          explanation: true,
          createdAt: true,
        },
      }),
    ),
  ]);

  const currentBlockers: string[] = [];
  if (blockerState?.currentBlocker) currentBlockers.push(blockerState.currentBlocker);
  // Pipeline-stage blockers
  const blockedStages = pipelineStagesRaw.filter(
    (s) => s.status === "BLOCKED" || s.status === "FAILED",
  );
  for (const s of blockedStages.slice(0, 5)) {
    if (s.failureReason) currentBlockers.push(`${s.stageName}: ${s.failureReason}`);
  }

  // The worker's self-aware requests for what it needs to do its job better —
  // surfaced at the END of the developer report (spec).
  // try/catch (not .catch) so a mocked prisma without this delegate — which
  // throws synchronously on `.findMany` — degrades to an empty list.
  let workerRequestsRaw: DeveloperAuditData["workerRequests"] = [];
  try {
    workerRequestsRaw = await prisma.adminWorkerDeveloperRequest.findMany({
      where: { status: "OPEN" },
      orderBy: [{ severity: "desc" }, { occurrences: "desc" }, { updatedAt: "desc" }],
      take: 50,
      select: {
        kind: true,
        title: true,
        detail: true,
        severity: true,
        occurrences: true,
        source: true,
      },
    });
  } catch {
    workerRequestsRaw = [];
  }

  // Self-maintenance: the SAME persisted-only reader the admin diagnostics page
  // uses, so the PDF and the page can never disagree. Two indexed reads; it
  // never re-senses and never runs a repair — a report must not repair.
  const selfMaintenance = await readSelfMaintenanceSummary(prisma).catch(() => null);

  // Python brain diagnostics (defensive — partial mocks yield zeros).
  const pythonBrainDiagnostics = await (async () => {
    const empty = {
      totalCalls: 0,
      okCalls: 0,
      failedCalls: 0,
      avgLatencyMs: 0,
      avgConfidence: 0,
      avgRisk: 0,
      safeToAutoExecuteRate: 0,
      selectActionCalls: 0,
      learningEvents: 0,
      strategyMemoryRows: 0,
      degradedEvents: 0,
      finalBrain: "unknown",
      byOp: [] as Array<{ op: string; count: number }>,
    };
    try {
      const [
        total,
        ok,
        safe,
        agg,
        selectCalls,
        learning,
        memory,
        degraded,
        byOpRaw,
        lastDecided,
        byRiskRaw,
      ] = await Promise.all([
        prisma.adminWorkerBrainCall.count({ where: { createdAt: { gte: since } } }),
        prisma.adminWorkerBrainCall.count({ where: { createdAt: { gte: since }, ok: true } }),
        prisma.adminWorkerBrainCall.count({
          where: { createdAt: { gte: since }, safeToAutoExecute: true },
        }),
        prisma.adminWorkerBrainCall.aggregate({
          where: { createdAt: { gte: since } },
          _avg: { elapsedMs: true, confidence: true },
        }),
        prisma.adminWorkerBrainCall.count({
          where: { createdAt: { gte: since }, op: "select_action" },
        }),
        prisma.adminWorkerBrainCall.count({
          where: { createdAt: { gte: since }, op: "learn_from_outcome" },
        }),
        prisma.adminWorkerMemory.count(),
        prisma.adminWorkerLog.count({
          where: {
            createdAt: { gte: since },
            eventName: {
              in: [
                "python_brain_unavailable",
                "python_brain_invalid_decision",
                "python_brain_rejected_action",
              ],
            },
          },
        }),
        prisma.adminWorkerBrainCall.groupBy({
          by: ["op"],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
        }),
        prisma.adminWorkerLog.findFirst({
          where: { eventName: "brain_decided" },
          orderBy: { createdAt: "desc" },
          select: { safeMetadata: true },
        }),
        prisma.adminWorkerBrainCall.groupBy({
          by: ["riskLevel"],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
        }),
      ]);
      // Average brain risk: map the risk ladder to 0..1 and weight by count.
      const riskWeight: Record<string, number> = {
        none: 0,
        low: 0.25,
        medium: 0.5,
        high: 0.75,
        critical: 1,
      };
      const riskRows = byRiskRaw as Array<{ riskLevel: string; _count: { _all: number } }>;
      const riskTotal = riskRows.reduce((s, r) => s + r._count._all, 0);
      const avgRisk =
        riskTotal > 0
          ? riskRows.reduce((s, r) => s + (riskWeight[r.riskLevel] ?? 0.5) * r._count._all, 0) /
            riskTotal
          : 0;
      return {
        totalCalls: total,
        okCalls: ok,
        failedCalls: Math.max(0, total - ok),
        avgLatencyMs: agg._avg.elapsedMs ?? 0,
        avgConfidence: agg._avg.confidence ?? 0,
        avgRisk,
        safeToAutoExecuteRate: total > 0 ? safe / total : 0,
        selectActionCalls: selectCalls,
        learningEvents: learning,
        strategyMemoryRows: memory,
        degradedEvents: degraded,
        finalBrain:
          (lastDecided?.safeMetadata as { finalBrain?: string } | null)?.finalBrain ?? "unknown",
        byOp: (byOpRaw as Array<{ op: string; _count: { _all: number } }>).map((o) => ({
          op: o.op,
          count: o._count._all,
        })),
      };
    } catch {
      return empty;
    }
  })();

  const intelligenceLab = await collectIntelligenceLabData(prisma, { limit: 10 });
  const skillRuntime = await collectSkillCapabilityData(prisma, { limit: 15 });

  // System/code-update version memory + open escalations (spec bullets 4-8).
  // Guarded so a partial Prisma mock (or a delegate missing before migration
  // 0048 is applied) degrades to empty rather than throwing synchronously on
  // member access — the `.catch` alone can't catch a missing-delegate throw.
  const safeRows = async (fn: () => Promise<unknown>): Promise<Array<Record<string, unknown>>> => {
    try {
      return (await fn()) as Array<Record<string, unknown>>;
    } catch {
      return [];
    }
  };
  const [codeVersionRows, openEscalationRows] = await Promise.all([
    safeRows(() =>
      prisma.adminWorkerCodeVersion.findMany({ orderBy: { capturedAt: "desc" }, take: 10 }),
    ),
    safeRows(() =>
      prisma.adminWorkerEscalation.findMany({
        where: { resolvedAt: null },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ),
  ]);
  const codeVersions = codeVersionRows.map((v) => ({
    versionLabel: String(v.versionLabel),
    sha: (v.sha as string | null) ?? null,
    changedSummary: (v.changedSummary as string | null) ?? null,
    fileCount: Number(v.fileCount) || 0,
    routeCount: Number(v.routeCount) || 0,
    prismaModelCount: Number(v.prismaModelCount) || 0,
    capturedAt: v.capturedAt as Date,
  }));
  const openEscalations = openEscalationRows.map((e) => ({
    kind: String(e.kind),
    severity: String(e.severity),
    contentType: (e.contentType as string | null) ?? null,
    detail: String(e.detail),
    occurrences: Number(e.occurrences) || 1,
    emailDelivery: (e.emailDelivery as string | null) ?? null,
    emailSentAt: (e.emailSentAt as Date | null) ?? null,
    createdAt: e.createdAt as Date,
  }));

  return {
    generatedAt: new Date(),
    period,
    pythonBrainDiagnostics,
    intelligenceLab,
    skillRuntime,
    codeVersions,
    openEscalations,
    workerRequests: workerRequestsRaw,
    selfMaintenance,
    diagnosticsResults,
    diagnosticsSummary: summarizeRatings(diagnosticsResults),
    recentPasses,
    workerLogs,
    brainDecisions: brainDecisionsRaw.map((d) => ({
      id: d.id,
      createdAt: d.createdAt,
      chosenAction: d.chosenAction,
      missionStage: d.missionStage,
      contentType: d.contentType,
      confidence: d.confidence,
      riskScore: d.riskScore,
      reason: d.reason,
      brainExplanation: d.brainExplanation,
      brainFailure: d.brainFailure,
    })),
    pipelineStages: pipelineStagesRaw,
    contentGoals: contentGoalsRaw.map((g) => ({
      contentType: g.contentType,
      minimumTarget: g.minimumTarget,
      desiredTarget: g.desiredTarget,
      canonicalMax: g.canonicalMax ?? null,
      currentValidCount: g.currentValidCount,
      gapCount: g.gapCount,
      status: g.status,
    })),
    growthSnapshots: growthSnapshotsRaw.map((s) => ({
      contentType: s.contentType,
      status: s.status,
      gap: s.gap,
      growth24h: s.growth24h,
      growth7d: s.growth7d,
      recommendation: s.recommendation,
      createdAt: s.createdAt,
    })),
    sourceCoverage: sourceCoverageRaw.map((c) => ({
      contentType: c.contentType,
      coverageScore: c.coverageScore,
      blockedByCoverage: c.blockedByCoverage,
      blockReason: c.blockReason,
    })),
    sourceReputation: sourceReputationRaw.map((r) => ({
      sourceHost: r.sourceHost,
      contentType: r.contentType,
      reputationTier: r.reputationTier,
      publicPublishRate: r.publicPublishRate,
      qaPassRate: r.qaPassRate,
      fetchSuccessRate: r.fetchSuccessRate,
      paused: r.paused,
    })),
    recentMemory: recentMemoryRaw.map((m) => ({
      memoryType: m.memoryType,
      memoryKey: m.memoryKey,
      confidence: m.confidence,
      successCount: m.successCount,
      failureCount: m.failureCount,
      lastUsedAt: m.lastUsedAt,
    })),
    repairPlans: repairPlansRaw.map((p) => ({
      id: p.id,
      kind: p.kind,
      status: p.status,
      attempts: p.attempts,
      maxAttempts: p.maxAttempts,
      finalResult: p.finalResult,
      createdAt: p.createdAt,
    })),
    postPublishVerifications: postPublishVerificationsRaw.map((v) => ({
      contentType: v.contentType,
      contentId: v.contentId,
      slug: v.slug,
      result: v.result,
      errorMessage: v.errorMessage,
      createdAt: v.createdAt,
    })),
    rollbackLedger: rollbackLedgerRaw.map((r) => ({
      contentType: r.contentType,
      slug: r.slug,
      previousPublicState: r.previousPublicState,
      failedVerificationReason: r.failedVerificationReason,
      rollbackAction: r.rollbackAction,
      rollbackResult: r.rollbackResult,
      humanReviewCreated: r.humanReviewCreated,
      restorable: r.restorable,
      createdAt: r.createdAt,
    })),
    strictQAResults: strictQAResultsRaw.map((q) => ({
      id: q.id,
      contentType: q.contentType,
      status: q.status,
      finalScore: q.finalScore,
      blockingReasons: q.blockingReasons,
      createdAt: q.createdAt,
    })),
    qualityScores: qualityScoresRaw.map((q) => ({
      id: q.id,
      contentType: q.contentType,
      contentId: q.contentId,
      finalScore: q.finalScore,
      threshold: q.threshold,
      passed: q.passed,
      failedDimensions: q.failedDimensions,
      createdAt: q.createdAt,
    })),
    structuredBlockStats: {
      total: sourceBlocksRaw,
      rejected: rejectedBlockCount,
      perType: sourceBlocksByType.map((b) => ({
        blockType: b.blockType,
        count: b._count._all,
      })),
    },
    contentFunnel: await collectContentFunnel(prisma),
    currentBlockers,
    rejectedAlternatives: rejectedAlternativesRaw.map((r) => ({
      decisionId: r.decisionId,
      missionStage: r.missionStage,
      actionType: r.actionType,
      actionScore: r.actionScore,
      rejectedReason: r.rejectedReason ?? "lower score",
      createdAt: r.createdAt,
    })),
    reasoningGraph: reasoningGraphRaw,
    whyNoGrowth: await collectWhyNoGrowthSnapshot(prisma),
  };
}

/**
 * Spec §17: per-content-type growth funnel for the Developer Audit.
 * Best-effort: degrades to an empty array on failure.
 */
async function collectContentFunnel(
  prisma: PrismaClient,
): Promise<DeveloperAuditData["contentFunnel"]> {
  try {
    const { computeContentFunnel } = await import("./content-growth-monitor");
    const rows = await computeContentFunnel(prisma);
    return rows.map((r) => ({
      contentType: r.contentType,
      candidatesDiscovered: r.candidatesDiscovered,
      packageArtifactsCreated: r.packageArtifactsCreated,
      strictQAPasses: r.strictQAPasses,
      publishedItems: r.publishedItems,
      postPublishPasses: r.postPublishPasses,
      firstEmptyStage: r.firstEmptyStage,
    }));
  } catch {
    return [];
  }
}

/**
 * Snapshot the live why-no-growth diagnostic for the Developer Audit
 * (spec §15 + §16). Best-effort: degrades to null on failure.
 */
async function collectWhyNoGrowthSnapshot(
  prisma: PrismaClient,
): Promise<DeveloperAuditData["whyNoGrowth"]> {
  try {
    const { diagnoseWhyNoGrowth } = await import("./why-no-growth");
    const report = await diagnoseWhyNoGrowth(prisma);
    return {
      blocker: report.blocker,
      blockerExplanation: report.blockerExplanation,
      exactTable: report.exactTable,
      nextAutomaticRepair: report.nextAutomaticRepair,
      nextWorkerDecision: report.nextWorkerDecision,
      checks: report.checks.map((c) => ({
        stage: c.stage,
        ok: c.ok,
        count: c.count,
        detail: c.detail,
      })),
    };
  } catch {
    return null;
  }
}

/**
 * Developer Audit table of contents (spec §19). The PDF generator
 * uses this list both for the actual TOC and to enforce that every
 * section is at least present in the audit (even if empty), so
 * comparing two audits over time is straightforward.
 */
export const DEVELOPER_AUDIT_SECTIONS = [
  "Table of Contents",
  "Executive Summary",
  "Diagnostics Results",
  "Self-maintenance",
  "Admin Worker Brain Decisions",
  "Python Brain Diagnostics",
  "Rejected Alternatives",
  "Reasoning Graph",
  "Mission Plans",
  "Intelligence Laboratory",
  "Certified Admin Skill Runtime",
  "Code Version History",
  "Open Escalations",
  "Pipeline Stage History",
  "Content Goal Progress",
  "Content Growth Funnel",
  "Source Coverage",
  "Discovery Logs",
  "Fetch Logs",
  "Source Read Logs",
  "Structured Block Logs",
  "Classification Logs",
  "Extraction Logs",
  "Package Artifact Logs",
  "Checklist and Citation Logs",
  "Verification Logs",
  "QA Logs",
  "Strict QA Logs",
  "Quality Score Logs",
  "Publishing Logs",
  "Post-Publish Verification Logs",
  "Rollback Ledger",
  "Search and Sitemap Logs",
  "Cache Logs",
  "Repair Logs",
  "Security Logs",
  "Source Reputation Changes",
  "Memory Changes",
  "Why No Content Growth",
  "Current Blockers",
  "Recommended Repairs",
  "Worker Logs",
  "System Logs",
  "Content Growth and Publishing",
  "Worker Requests",
] as const;

export type DeveloperAuditSection = (typeof DEVELOPER_AUDIT_SECTIONS)[number];

export interface MonthlySummary {
  monthStart: Date;
  monthEnd: Date;
  totalContentBuilt: number;
  totalContentPublished: number;
  totalContentRejected: number;
  totalContentDeleted: number;
  totalSourcesUsed: number;
  bestSources: Array<{ host: string; saved: number }>;
  worstSources: Array<{ host: string; failures: number }>;
  workerUptimePct: number;
  workerFailures: number;
  securityEvents: number;
}

/**
 * Compute the high-level monthly summary the email body shows.
 * Detailed per-day breakdown is computed by `dailyBreakdown`.
 */
export async function buildMonthlySummary(
  prisma: PrismaClient,
  monthStart: Date,
  monthEnd: Date,
): Promise<MonthlySummary> {
  const [passes, bestSources, securityCount] = await Promise.all([
    prisma.adminWorkerPass.findMany({
      where: { startedAt: { gte: monthStart, lte: monthEnd } },
    }),
    prisma.adminWorkerSourceReputation.findMany({
      orderBy: { publicPublishRate: "desc" },
      take: 5,
    }),
    prisma.securityEvent.count({
      where: { createdAt: { gte: monthStart, lte: monthEnd } },
    }),
  ]);

  const totals = passes.reduce(
    (acc, p) => ({
      built: acc.built + p.contentBuilt,
      published: acc.published + p.contentPublished,
      rejected: acc.rejected + p.contentRejected,
      failures: acc.failures + (p.status === "FAILED" ? 1 : 0),
      total: acc.total + 1,
    }),
    { built: 0, published: 0, rejected: 0, failures: 0, total: 0 },
  );
  const uptime = totals.total === 0 ? 0 : 1 - totals.failures / totals.total;

  return {
    monthStart,
    monthEnd,
    totalContentBuilt: totals.built,
    totalContentPublished: totals.published,
    totalContentRejected: totals.rejected,
    totalContentDeleted: 0,
    totalSourcesUsed: bestSources.length,
    bestSources: bestSources.map((s) => ({
      host: s.sourceHost,
      saved: Math.round(s.publicPublishRate * 100),
    })),
    worstSources: [],
    workerUptimePct: uptime,
    workerFailures: totals.failures,
    securityEvents: securityCount,
  };
}

/** Return the last calendar day of the given month. */
export function lastDayOfMonth(year: number, month0: number): Date {
  return new Date(year, month0 + 1, 0);
}

export function isLastDayOfMonth(d: Date): boolean {
  const tomorrow = new Date(d);
  tomorrow.setDate(d.getDate() + 1);
  return tomorrow.getMonth() !== d.getMonth();
}

/**
 * True when `d` falls on the last day of its month in UTC, whatever the host's time zone.
 * The monthly report's months are UTC months (monthly-report-job.ts); asked in the host's
 * own zone instead, a worker in New York took the evening of January 31 (already February
 * 1 in UTC) for February's last day and sent February's report a month early.
 */
export function isLastDayOfMonthUtc(d: Date): boolean {
  const tomorrow = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  return tomorrow.getUTCMonth() !== d.getUTCMonth();
}
