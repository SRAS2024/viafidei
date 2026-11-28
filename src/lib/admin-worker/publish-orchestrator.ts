/**
 * PublishOrchestrator (spec §13). The single entry point the
 * autonomous publish path goes through. Handles:
 *
 *   - receive validated package
 *   - check quality score >= content-type threshold
 *   - check duplicate keys (slug, canonical name)
 *   - check public tab placement (publicRouteFor returns a valid path)
 *   - check slug uniqueness
 *   - persist the published row
 *   - mark strict public flags (already in PublishedContent.isPublished)
 *   - update content goals
 *   - request search index refresh
 *   - request sitemap refresh
 *   - revalidate cache
 *   - record post-publish verification result
 *
 * The orchestrator never approves doctrinally-sensitive content
 * without the cross-source verifier signing off — VerifierOutcome
 * is a required input.
 *
 * Idempotence: re-running the orchestrator on the same package +
 * checksum is a no-op (the same PublishedContent row exists and is
 * returned untouched).
 */

import { recordSlugRename } from "@/lib/data/slug-aliases";
import type { ChecklistContentType, Prisma, PrismaClient } from "@prisma/client";

import { CONFIDENCE_THRESHOLDS } from "./decisions";
import { refreshContentGoals } from "./content-goals";
import { resolveContentSubtype } from "./content-subtype";
import { isBrainEnabled } from "./intelligence";
import { writeAdminWorkerLog } from "./logs";
import { publicRouteFor } from "./public-routes";
import { validatePayload } from "@/lib/checklist/schemas";
import { authorityLevelForHost } from "@/lib/checklist/sources/authority-registry";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";
import { derivedColumnsFor } from "@/lib/content-shared/derived-columns";
import { evaluatePublishGate } from "./publisher";
import { evaluatePublishSafety, type SafetyBlockReason } from "./publish-safety";
import { recordReasoningEdge } from "./reasoning-graph";
import type { QualityInputs } from "./quality";
import type { VerifierOutcome } from "./verifier";
import { citationSourceKey } from "./web-extraction-helpers";

export interface PublishOrchestratorInput {
  contentType: string;
  contentId: string; // checklistItemId
  title: string;
  slug: string;
  payload: Prisma.InputJsonValue;
  authorityLevel: string;
  finalScore: number;
  qaPassed: boolean;
  hasSourceEvidence: boolean;
  isDoctrinallySensitive: boolean;
  confidence: number;
  verifier?: VerifierOutcome;
  /**
   * Independent pages (another source than the item's own) whose stored
   * cross-source evidence confirmed the item — the web artifact's corroborating
   * citations. Each is an agreement for the proof packet, and its registry
   * authority joins the proof's authority evidence.
   */
  corroboratingSources?: string[];
  /** Spec §5: when supplied, gate requires status="PASSED". */
  strictQAArtifactId?: string;
  /**
   * Skip the post-publish side effects (post-publish verification, search /
   * sitemap / cache verification). These are non-gating follow-ups, so this is
   * safe for bulk seeding where running them per item would be O(n²); the
   * worker still runs full verification in its normal passes. The publish
   * itself — safety gate + full quality gate + persist — is unchanged.
   */
  skipPostPublishSideEffects?: boolean;
  /**
   * Skip the brain-backed ADVISORY screens (communion-risk screen, semantic
   * dedupe). These are best-effort, fail-open safety flags about an external
   * SOURCE — not gates. For the worker's own curated ground-truth knowledge
   * base (hand-verified Catholic content from Vatican/Catechism authorities,
   * shipped with citations and a verifier sign-off) there is no external
   * source to screen, so they are pure latency. The deterministic gates —
   * communion screen's intent is preserved by the curated provenance, plus the
   * safety gate, the full ten-dimension quality gate, and the verifier
   * evidence — still run on every item. Defaults to false: the live-fetch
   * pipeline always runs the brain screens.
   */
  skipBrainScreens?: boolean;
  /**
   * When the checklist item is ALREADY published under a different slug,
   * rename that live row to this slug (through the content-protection gate,
   * so the change is snapshotted and reversible) instead of reporting a
   * duplicate. Default false: the caller gets `duplicate` with the live slug.
   */
  allowUpdate?: boolean;
}

export type OrchestratorResult =
  | {
      kind: "published";
      publishedContentId: string;
      slug: string;
      route: string;
      reason: string;
    }
  | {
      kind: "blocked";
      reason: string;
      gate?: string;
      blockedBy: string;
      /**
       * True when the block is a transient infrastructure failure (a database
       * error reading the strict-QA row, writing the quality score, or
       * persisting the row) rather than a verdict about the content. The
       * caller retries these with backoff instead of rejecting the item.
       */
      retryable?: boolean;
    }
  // Spec §6: "repair" is distinct from "review". A repairable failure
  // (e.g. strict QA NEEDS_REPAIR, quality score just below threshold)
  // goes to repair first; "review" is reserved for genuinely
  // ambiguous / conflicting cases a human must adjudicate.
  | { kind: "repair"; reason: string }
  | { kind: "review"; reason: string }
  | { kind: "duplicate"; existingId: string; reason: string };

export async function runPublishOrchestrator(
  prisma: PrismaClient,
  input: PublishOrchestratorInput,
): Promise<OrchestratorResult> {
  // 00. A rejected checklist item stays off the site until a person lifts the
  // rejection. Nothing below reads the item's status, and the worker can offer a
  // withdrawn row again on any pass (a re-sweep of a structured source, a curated
  // seed, a parish refresh), so this comes before every other gate.
  const rejected = await refuseRejectedItem(prisma, input, input.contentId);
  if (rejected) return rejected;

  // 0. Strict QA artifact requirement (spec §5/§6 follow-up).
  // When a strictQAArtifactId is supplied, the publish gate refuses
  // unless the AdminWorkerStrictQAResult row exists with status =
  // "PASSED".
  if (input.strictQAArtifactId) {
    const { readStrictQAResult } = await import("./strict-qa");
    const { result: qa, error: qaUnreadable } = await readStrictQAResult(
      prisma,
      input.strictQAArtifactId,
    );
    if (qaUnreadable) {
      // A database error is not a verdict on the artifact: retry it.
      return {
        kind: "blocked",
        blockedBy: "strict-qa",
        retryable: true,
        reason: "strict-QA result could not be read (database error)",
      };
    }
    if (!qa) {
      // The artifact reached the publish queue without a persisted strict-QA
      // row (the upsert failed while its status still advanced). That is a
      // pipeline gap, not a content verdict: the caller re-queues it for QA.
      return {
        kind: "blocked",
        blockedBy: "strict-qa-missing",
        reason: "no AdminWorkerStrictQAResult row for this artifact",
      };
    }
    if (qa.status !== "PASSED") {
      const reason = `strict QA status=${qa.status} (finalScore=${qa.finalScore.toFixed(2)}, blocking=${qa.blockingReasons.join("; ") || "(none)"})`;
      if (qa.status === "NEEDS_REPAIR") {
        // Spec §6: needs repair, not review — repair first.
        return { kind: "repair", reason };
      }
      return { kind: "blocked", blockedBy: "strict-qa", reason };
    }
  }

  // 0a. Publish-safety pattern blockers (spec §15). Deterministic checks on
  // the title / body / source URL that catch the obvious-wrong content schema
  // validation lets through: a placeholder "prayer", an article ABOUT a
  // prayer, a hospital filed as a saint, a livestream or donation page as the
  // source. Hard reasons block outright; the rest go to repair (re-extraction)
  // when there is an artifact to repair, bounded by the retry budget.
  const payloadRecord =
    input.payload && typeof input.payload === "object" && !Array.isArray(input.payload)
      ? (input.payload as Record<string, unknown>)
      : null;
  const citations = collectCitations(payloadRecord);
  const sourceUrl = payloadSourceUrl(payloadRecord);
  const bodyText = payloadBodyText(payloadRecord);
  const safetyRaw = evaluatePublishSafety({
    contentType: input.contentType,
    title: input.title,
    slug: input.slug,
    sourceUrl,
    bodyText,
    hasSourceEvidence: input.hasSourceEvidence || citations.length > 0 || Boolean(sourceUrl),
  });
  // Whether a body exists at all is the strict schema's / strict-QA's call
  // (they own completeness); the safety gate's job is the placeholder /
  // fragment PATTERN, which needs a body to inspect.
  const safetyReasons =
    bodyText === undefined
      ? safetyRaw.reasons.filter((r) => r !== "incomplete_prayer")
      : safetyRaw.reasons;
  const safety = { ...safetyRaw, reasons: safetyReasons, blocked: safetyReasons.length > 0 };
  if (safety.blocked) {
    const hard = safety.reasons.filter((r) => HARD_SAFETY_REASONS.has(r));
    const reason = `publish safety: ${safety.reasons.join(", ")} — ${safety.details.join("; ")}`;
    await logBlocked(prisma, input, reason);
    if (hard.length > 0 || !input.strictQAArtifactId) {
      return { kind: "blocked", blockedBy: "safety", reason };
    }
    const { consumeRetryBudget } = await import("./human-review");
    const budget = await consumeRetryBudget(prisma, "safety-repair", input.strictQAArtifactId, {
      reason,
    });
    if (!budget.allowed) {
      return { kind: "blocked", blockedBy: "safety", reason: `${reason} [repair budget spent]` };
    }
    const { filePlan } = await import("./repair-plans");
    await filePlan(prisma, {
      kind: "EXTRACT_FAILED",
      failedEntity: input.strictQAArtifactId,
      repairAction: `Re-extract ${input.contentType}/${input.slug}; publish safety flagged ${safety.reasons.join(", ")}.`,
      metadata: {
        artifactId: input.strictQAArtifactId,
        contentType: input.contentType,
        slug: input.slug,
        safetyReasons: safety.reasons,
        attempt: budget.attempts,
      },
    }).catch(() => undefined);
    return { kind: "repair", reason };
  }

  if (input.strictQAArtifactId) {
    // 0'. Schema (R1). A web artifact publishes the payload its content schema
    // defines, validated here at the single publish writer — the dispatcher
    // maps and validates first, so this is the backstop for any other caller
    // that publishes an artifact. The zod defaults are applied; keys outside
    // the schema (sourceUrl, latin/greek, …) are kept. A refused payload goes
    // to repair: re-extraction heals the artifact only if its fresh fields map.
    const schema = validatePublishPayload(input.contentType, input.payload);
    if (!schema.ok) {
      const reason = `SCHEMA_FIELDS_MISSING: ${input.contentType} payload failed schema validation: ${schema.errors
        .slice(0, 3)
        .join("; ")}`;
      await logBlocked(prisma, input, reason);
      const { filePlan } = await import("./repair-plans");
      await filePlan(prisma, {
        kind: "EXTRACT_FAILED",
        failedEntity: input.strictQAArtifactId,
        repairAction: `Re-extract ${input.contentType}/${input.slug}: ${reason}`,
        metadata: {
          artifactId: input.strictQAArtifactId,
          contentType: input.contentType,
          origin: "schema_payload",
          errors: schema.errors.slice(0, 10),
        },
      }).catch(() => undefined);
      return { kind: "repair", reason };
    }
    input = { ...input, payload: schema.payload as Prisma.InputJsonValue };
  }

  // 0b. Proof-based publishing for sensitive Catholic content (spec). When the
  // brain is online, doctrinally / liturgically / authority-sensitive types
  // must pass a proof packet AND the logic-rule invariants, or they route to
  // review (or block on an unresolved conflict). Offline, the verifier + QA
  // gates below still protect sensitive content.
  //
  // The proof is only as good as the evidence handed over: the brain's proof
  // conditions are ≥2 sources, authority ≥ USCCB, ≥1 citation, no unresolved
  // conflict and ≥1 agreement, and its doctrinal invariant needs
  // trustedSourceCount ≥ 2. Sending an empty evidence object (and the slug as
  // the claim) made the gate unsatisfiable by construction — every proof-gated
  // publish was parked in review. Build the real evidence from the package.
  if (isBrainEnabled() && !input.skipBrainScreens) {
    const { evaluateSensitivePublish, isProofRequired } = await import("./proof-publishing");
    if (isProofRequired(input.contentType)) {
      const decision = await evaluateSensitivePublish(prisma, {
        contentType: input.contentType,
        contentId: input.contentId,
        claim: { contentType: input.contentType, text: input.title, slug: input.slug },
        evidence: buildProofEvidence(input, citations),
        state: buildInvariantState(input, citations, sourceUrl, payloadRecord),
      });
      if (decision.action === "block") {
        return { kind: "blocked", blockedBy: "proof", reason: decision.reasons.join("; ") };
      }
      if (!decision.allow) {
        const reason = `proof-based publishing: ${decision.reasons.join("; ")}`;
        // The cross-source verifier is the deterministic, evidence-backed
        // check for sensitive content; when it has signed off, an incomplete
        // proof packet (typically "below Vatican authority") is advisory —
        // log it and let the quality gate below decide, rather than parking
        // verified content for a proof the brain cannot complete.
        if (input.verifier?.publishAllowed === true) {
          await writeAdminWorkerLog(prisma, {
            category: "PUBLISHING",
            severity: "INFO",
            eventName: "proof_review_advisory",
            message: `Proof packet advisory for ${input.contentType}/${input.slug} (verifier signed off; continuing to the quality gate): ${reason}`,
            contentType: input.contentType,
            safeMetadata: { reasons: decision.reasons },
          }).catch(() => undefined);
        } else {
          await logBlocked(prisma, input, reason);
          return { kind: "review", reason };
        }
      }
    }
  }

  // 1. Sensitive content requires verifier sign-off.
  if (input.isDoctrinallySensitive) {
    if (!input.verifier) {
      return {
        kind: "blocked",
        blockedBy: "verifier",
        reason: "doctrinally sensitive content requires verifier sign-off",
      };
    }
    if (!input.verifier.publishAllowed) {
      // Spec §5 follow-up: missing evidence → repair (file
      // VALIDATION_EVIDENCE_MISSING); conflicts → human review;
      // hard blocker → blocked.
      const reason = `verifier blocked: ${input.verifier.summary}`;
      const missing = input.verifier.missingRequired ?? [];
      if (missing.length > 0 && !input.verifier.hasConflict && input.strictQAArtifactId) {
        const { filePlan } = await import("./repair-plans");
        await filePlan(prisma, {
          kind: "VALIDATION_EVIDENCE_MISSING",
          failedEntity: input.strictQAArtifactId,
          repairAction: `Fetch + compare validation sources for ${missing.join(", ")}.`,
          metadata: { contentType: input.contentType, slug: input.slug, missing },
        }).catch(() => undefined);
        return { kind: "repair", reason };
      }
      if (input.verifier.hasConflict) {
        return { kind: "review", reason };
      }
      return { kind: "blocked", blockedBy: "verifier", reason };
    }
  }

  // 1c. Catholic communion-risk screen (intelligence brain). A
  //     *verification flag*, not a canonical ruling: when the title /
  //     payload trips the communion-risk threshold, route to human review
  //     rather than auto-publishing ("communion risk, no publish" —
  //     prevent unsafe publishing until verified). Fail-open: when the
  //     brain is disabled or offline this is a no-op and the existing
  //     gates below still apply. Skipped for the worker's own curated
  //     ground-truth (skipBrainScreens): there is no external source to screen.
  let communionRiskScore = 0;
  if (!input.skipBrainScreens) {
    const { screenCommunionRisk } = await import("./intelligence/service");
    const screenText = `${input.title}\n${JSON.stringify(input.payload)}`.slice(0, 8000);
    const screen = await screenCommunionRisk(
      prisma,
      { name: input.title, text: screenText },
      { contentType: input.contentType, entityId: input.contentId },
    );
    if (screen.available) communionRiskScore = screen.risk;
    if (screen.available && screen.block) {
      const reason = `communion risk ${screen.risk.toFixed(2)} (${screen.verdict}); requires human verification before publish — flags: ${
        screen.flags.slice(0, 3).join("; ") || "n/a"
      }`;
      await logBlocked(prisma, input, reason);
      return { kind: "review", reason };
    }
  }

  // 1d. Semantic duplicate gate (intelligence brain). Catches near-duplicates
  //     the slug/canonical checks miss — alternate titles, fuzzy + semantic
  //     overlap — across other published items of the same type. The item's
  //     own slug is excluded so idempotent re-publish/update still works.
  //     Fully skipped (no DB query) when the brain is disabled, so it is
  //     inert in tests and non-blocking. "duplicate detected, no publish."
  //     Also skipped for curated ground-truth (skipBrainScreens): the curated
  //     slug uniqueness is already guaranteed by the registry + dedup gate.
  if (isBrainEnabled() && !input.skipBrainScreens) {
    try {
      const { checkDuplicate } = await import("./intelligence/service");
      const candidates = await prisma.publishedContent
        .findMany({
          where: {
            isPublished: true,
            contentType: input.contentType as ChecklistContentType,
            slug: { not: input.slug },
          },
          take: 200,
          select: { id: true, title: true, slug: true },
        })
        .catch(() => [] as Array<{ id: string; title: string; slug: string }>);
      if (candidates.length > 0) {
        const dup = await checkDuplicate(
          prisma,
          { title: input.title, slug: input.slug },
          candidates.map((c) => ({ id: c.id, title: c.title, slug: c.slug })),
          { contentType: input.contentType, entityId: input.contentId },
        );
        if (dup.available && dup.isDuplicate && dup.bestMatchId) {
          const reason = `semantic duplicate of published ${dup.bestMatchId} (score ${dup.bestScore.toFixed(2)})`;
          await logBlocked(prisma, input, reason);
          return { kind: "duplicate", existingId: dup.bestMatchId, reason };
        }
      }
    } catch {
      // Intelligence dedupe is a best-effort safety check; never block publishing on its failure.
    }
  }

  // 1e. Specialist panel review (intelligence brain). The unified 12-member
  //     reviewer panel (planner, skeptic, Catholic-safety, source-authority,
  //     duplicate, completeness, citation, repair, codebase, test-coverage,
  //     security, mission) weighs the candidate; when it returns
  //     "block-or-review" (a blocking specialist objected — e.g. a sensitive
  //     type with no citations) we route to human review rather than
  //     auto-publishing. Advisory + fail-open; skipped for curated ground-truth.
  if (isBrainEnabled() && !input.skipBrainScreens) {
    try {
      let citationCount = 0;
      const p = input.payload as Record<string, unknown> | null;
      const cits = (p?.citations ?? p?.sources) as unknown;
      if (Array.isArray(cits)) citationCount = cits.length;
      // The pipeline-wide provenance store is the artifact's `fieldProvenance`
      // column (one entry per sourced field) — surfaced to the orchestrator as
      // `hasSourceEvidence` — plus any `sourceUrl`/`sourceHost` embedded in the
      // payload. Strict QA's provenance dimension AND the BUILD_READY drain's
      // citation gate (`lacksCitations`) both treat these as valid citations,
      // so the specialist panel MUST too. Without this, a fully-provenanced
      // item whose `extractedFields` simply carries no `citations`/`sources`
      // ARRAY was scored as 0-citation → the citation specialist objected →
      // the panel returned "block-or-review" → the item was routed to
      // NEEDS_REVIEW and NEVER published. That is the "built (QA-passed) but
      // none published" stall: every artifact cleared strict QA (finalScore
      // ~0.94) yet was parked in review at the publish step. Fold provenance
      // into the count so the panel's notion of "cited" matches the rest of
      // the pipeline. Genuinely uncited content (no provenance, no payload
      // source) still scores 0 and can still be objected to.
      if (citationCount === 0) {
        const hasPayloadSource =
          (typeof p?.sourceUrl === "string" && p.sourceUrl.length > 0) ||
          (typeof p?.sourceHost === "string" && p.sourceHost.length > 0);
        if (input.hasSourceEvidence) citationCount = 2;
        else if (hasPayloadSource) citationCount = 1;
      }

      const { specialistReviews } = await import("./intelligence");
      const { recordBrainCall } = await import("./intelligence/store");
      const panel = await specialistReviews({
        contentType: input.contentType,
        finalScore: input.finalScore,
        confidence: input.confidence,
        citationCount,
        communionRisk: communionRiskScore,
      }).catch(() => null);
      await recordBrainCall(prisma, "specialist_reviews", panel, {
        contentType: input.contentType,
        entityId: input.contentId,
      }).catch(() => undefined);

      const decision = (
        panel?.result as { decision?: string; blocking_specialists?: string[] } | null
      )?.decision;
      if (panel?.ok && decision === "block-or-review") {
        const blockers =
          (panel.result as { blocking_specialists?: string[] }).blocking_specialists ?? [];
        const reason = `specialist panel routed to review (objections: ${
          blockers.slice(0, 3).join(", ") || "panel"
        })`;
        await logBlocked(prisma, input, reason);
        return { kind: "review", reason };
      }
    } catch {
      // Specialist review is a best-effort safety check; never block on failure.
    }
  }

  // 2. Publish gate (quality + QA + source evidence + confidence).
  const gate = evaluatePublishGate({
    contentType: input.contentType,
    contentTitle: input.title,
    contentId: input.contentId,
    finalScore: input.finalScore,
    qaPassed: input.qaPassed,
    hasSourceEvidence: input.hasSourceEvidence,
    isDoctrinallySensitive: input.isDoctrinallySensitive,
    confidence: input.confidence,
  });
  if (gate.kind === "reject") {
    await logBlocked(prisma, input, gate.reason);
    return { kind: "blocked", blockedBy: "gate", reason: gate.reason };
  }
  if (gate.kind === "review") {
    await logBlocked(prisma, input, gate.reason);
    return { kind: "review", reason: gate.reason };
  }

  // 2b. Spec §4 + §6: ContentQualityScore is mandatory before publish
  //     and derives from the strict-QA dimensions when the artifact
  //     has a stored result. Only when no strict-QA row exists do we
  //     fall back to default inputs (this path also has the strict-QA
  //     gate refuse the publish above).
  //
  //     The mapping folds in source authority and verification evidence
  //     strength as quality factors (spec §6): sourceAuthorityScore is
  //     biased downward when the source authority is below VATICAN,
  //     and validationEvidenceScore is biased downward when the stored
  //     verifier outcome reports missing evidence. duplicate-safety is
  //     pulled from strict-QA and combined with the geometric mean by
  //     dragging completeness down to zero on a duplicate-safety
  //     failure (= refusal to publish a duplicate).
  // Build the full ten-dimension quality inputs (spec §12: store + enforce
  // the full quality model). Prefer strict-QA-derived dimensions; fall back
  // to coarse package-artifact defaults. There is no reduced-model path.
  let quality: QualityInputs | undefined;
  if (input.strictQAArtifactId) {
    const { getStrictQAResult } = await import("./strict-qa");
    const qa = await getStrictQAResult(prisma, input.strictQAArtifactId);
    const qaRow = await prisma.adminWorkerStrictQAResult
      .findUnique({ where: { packageArtifactId: input.strictQAArtifactId } })
      .catch(() => null);
    if (qa && qaRow) {
      // Source-authority factor: VATICAN=1.0, CATECHISM/LITURGICAL_BOOK/USCCB
      // =0.95, DIOCESAN=0.88, order/publisher/academic=0.85, COMMUNITY=0.78.
      const authorityFactor = sourceAuthorityFactor(input.authorityLevel);
      // Verification-evidence-strength factor: when a verifier outcome
      // is supplied, missing required fields drag validation down even
      // if the strict-QA validation score was high.
      const evidenceStrength = verificationEvidenceStrength(input.verifier);
      // Duplicate-safety failure → completeness + duplicateSafety = 0 so
      // the geometric mean is zero and the publish gate refuses (a
      // duplicate is not a valid publish). A pre-column strict-QA row
      // (undefined/null) is treated as "not yet measured" and passes.
      const duplicateOk =
        qaRow.duplicateSafetyScore === undefined || qaRow.duplicateSafetyScore === null
          ? true
          : qaRow.duplicateSafetyScore > 0;
      quality = {
        contentType: input.contentType,
        contentId: input.contentId,
        completenessScore: duplicateOk ? (qaRow.completenessScore ?? 1) : 0,
        correctnessScore: qaRow.correctnessScore ?? 1,
        formattingScore: qaRow.formattingScore ?? 1,
        sourceAuthorityScore: authorityFactor,
        fieldProvenanceScore: qaRow.provenanceScore ?? 1,
        validationEvidenceScore: (qaRow.validationScore ?? 1) * evidenceStrength,
        duplicateSafetyScore: duplicateOk ? (qaRow.duplicateSafetyScore ?? 1) : 0,
        publicRenderingScore: qaRow.publicReadinessScore ?? 1,
        // Doctrinally-sensitive content cannot pass without the verifier
        // signing off — drives doctrinalSensitivity (and the gate) to 0.
        doctrinalSensitivityScore: input.isDoctrinallySensitive
          ? input.verifier?.publishAllowed
            ? 1
            : 0
          : 1,
        packageConsistencyScore: qaRow.correctnessScore ?? 1,
      };
    }
  }
  const qualityFinal: QualityInputs = quality ?? {
    contentType: input.contentType,
    contentId: input.contentId,
    completenessScore: input.qaPassed ? 1 : 0.5,
    correctnessScore: input.confidence,
    formattingScore: 0.8,
    sourceAuthorityScore: sourceAuthorityFactor(input.authorityLevel),
    fieldProvenanceScore: input.hasSourceEvidence ? 1 : 0,
    validationEvidenceScore: input.verifier?.publishAllowed
      ? 1
      : input.isDoctrinallySensitive
        ? 0
        : 0.8,
    duplicateSafetyScore: 1,
    publicRenderingScore: 1,
    doctrinalSensitivityScore: input.isDoctrinallySensitive
      ? input.verifier?.publishAllowed
        ? 1
        : 0
      : 1,
    packageConsistencyScore: input.qaPassed ? 1 : 0.8,
  };
  const { recordQualityScore, thresholdFor } = await import("./quality");
  let qualityWriteFailed = false;
  const qualityScore = await recordQualityScore(prisma, qualityFinal).catch(() => {
    qualityWriteFailed = true;
    return null;
  });
  // A failed ContentQualityScore write is a database error, not a low score.
  // It used to fall into the QUALITY_SCORE_FAILED repair below with a "missing"
  // score, which discarded a complete, QA-passed package; retry it instead.
  if (qualityWriteFailed) {
    return {
      kind: "blocked",
      blockedBy: "quality-score",
      retryable: true,
      reason: "ContentQualityScore could not be recorded (database error)",
    };
  }
  // Spec: publishing must use the FULL stored quality score. `passed`
  // already folds in the per-content-type threshold.
  if (!qualityScore || !qualityScore.passed) {
    const failed = qualityScore?.failedDimensions ?? [];
    const qualityThreshold = qualityScore?.threshold ?? thresholdFor(input.contentType);
    const reason = `ContentQualityScore ${qualityScore?.finalScore?.toFixed(2) ?? "missing"} below ${input.contentType} threshold ${qualityThreshold.toFixed(2)}${failed.length ? ` (failed dimensions: ${failed.join(", ")})` : ""}`;
    await logBlocked(prisma, input, reason);
    // Spec §4 + §9: file a QUALITY_SCORE_FAILED repair plan so the
    // package goes to repair first rather than being silently
    // rejected. The repair handler inspects the failed dimension and
    // chooses the targeted repair. When the artifact is repairable (we
    // have its id) the result is "repair", not "blocked".
    if (input.strictQAArtifactId) {
      const { filePlan } = await import("./repair-plans");
      await filePlan(prisma, {
        kind: "QUALITY_SCORE_FAILED",
        failedEntity: input.strictQAArtifactId,
        repairAction: `Re-extract ${input.contentType}/${input.slug}; quality score too low${failed.length ? ` (failed: ${failed.join(", ")})` : ""}.`,
        metadata: {
          contentType: input.contentType,
          slug: input.slug,
          finalScore: qualityScore?.finalScore ?? 0,
          threshold: qualityThreshold,
          failedDimensions: failed,
        },
      }).catch(() => undefined);
      return { kind: "repair", reason };
    }
    return { kind: "blocked", blockedBy: "quality-score", reason };
  }

  // 3. Public route placement.
  const routeInfo = publicRouteFor(input.contentType, input.slug);
  const route = routeInfo.slugPath;
  if (!route) {
    return {
      kind: "blocked",
      blockedBy: "route",
      reason: `no public route for content type ${input.contentType}`,
    };
  }

  // For PRAYER content, the worker fills in the authentic Latin (and Greek where
  // an authentic liturgical form exists) it can build itself — the deterministic
  // liturgical engine — before persisting, so the language toggle is populated
  // the moment the prayer is published, "as if it already had it". Anything the
  // engine cannot render faithfully is left untouched (the
  // ensure_prayer_translations maintenance skill routes those gaps to review).
  const payload = await enrichPrayerLanguages(input.contentType, input.payload);

  // Stamp the content subtype so the coverage model can track per-subtype
  // breadth (nothing else writes it, so subtype coverage read "untagged" for
  // every item). Deterministic + conservative — never guesses a doctrinal
  // document's kind. Only sets it when the payload doesn't already carry one.
  if (payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    if (p.contentSubtype == null) {
      const subtype = resolveContentSubtype(input.contentType, p);
      if (subtype) p.contentSubtype = subtype;
    }
  }

  // Freshness marker written at publish time; cache verification later
  // confirms this checksum is actually being served from the public route.
  const { computeContentChecksum } = await import("./cache-freshness");
  const contentChecksum = computeContentChecksum(input.title, payload);
  // Indexed query columns (feast day, sort year, subtype, geo, provenance) are
  // derived from the payload here, at the single publish choke point, so every
  // path that publishes writes them identically.
  const derived = derivedColumnsFor(
    input.contentType,
    (payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null) ?? null,
  );

  // 4. Duplicate check (slug + content type — schema-unique).
  const existing = await prisma.publishedContent
    .findFirst({
      where: { contentType: input.contentType as never, slug: input.slug },
      select: { id: true, isPublished: true, checklistItemId: true },
    })
    .catch(() => null);

  // 4a. The row under this slug may belong to another checklist item than the one
  //     being published (a fresh item made for a slug whose withdrawn row's item
  //     has a different canonical slug). Republishing it would bring back what that
  //     item's rejection took down.
  if (existing && !existing.isPublished && existing.checklistItemId !== input.contentId) {
    const rowRejected = await refuseRejectedItem(prisma, input, existing.checklistItemId);
    if (rowRejected) return rowRejected;
  }

  // 4b. Canonical-maximum gate (audit KB-15). A CLOSED content type has a hard
  //     maximum fixed by the faith (SACRAMENT = 7). Nothing enforced it at
  //     publish, so a web page classified SACRAMENT could be published under a
  //     new slug as an eighth one (production showed 8). Only blocks a NEW row:
  //     `existing` (a re-publish of a row that is already one of the seven) is
  //     untouched, and nothing is ever unpublished or deleted here.
  if (!existing) {
    // Fail-open at every step: a client without this delegate (or a database
    // blip) must never block a legitimate publish.
    const goal = await Promise.resolve()
      .then(() =>
        prisma.contentGoal?.findUnique({
          where: { contentType: input.contentType as never },
          select: { canonicalMax: true },
        }),
      )
      .catch(() => null);
    const canonicalMax = goal?.canonicalMax ?? null;
    if (canonicalMax != null && canonicalMax > 0) {
      const live = await Promise.resolve()
        .then(() =>
          prisma.publishedContent?.count({
            where: { contentType: input.contentType as never, isPublished: true },
          }),
        )
        .catch(() => null);
      // Fail-open on a count error (null): never block a legitimate publish on a
      // database blip. Only a READ number at/above the maximum refuses.
      if (typeof live === "number" && live >= canonicalMax) {
        const reason = `${input.contentType} is a closed content type with a canonical maximum of ${canonicalMax}; ${live} are already published, so "${input.title}" would be number ${live + 1}. Refusing to publish — this needs an operator, not another row.`;
        // An attempt to publish an eighth sacrament is an upstream classifier
        // bug, not routine traffic — surface it for a person.
        await writeAdminWorkerLog(prisma, {
          category: "PUBLISHING",
          severity: "WARN",
          eventName: "canonical_max_blocked",
          message: reason,
          contentType: input.contentType,
          safeMetadata: { slug: input.slug, canonicalMax, live },
        }).catch(() => undefined);
        return { kind: "blocked", blockedBy: "canonical_max", reason };
      }
    }
  }

  const publishedSubtitle = generateContentSubtitle({
    contentType: input.contentType,
    contentSubtype: (input.payload as Record<string, unknown> | null)?.contentSubtype as
      | string
      | null,
    title: input.title,
    fields: (input.payload as Record<string, unknown> | null) ?? {},
  });
  const republishData = {
    isPublished: true,
    publishedAt: new Date(),
    payload,
    title: input.title,
    subtitle: publishedSubtitle,
    contentChecksum,
    ...derived,
  };
  if (existing) {
    // Idempotent re-publish: if the row is already published, return
    // duplicate; otherwise update isPublished=true and return.
    if (existing.isPublished) {
      return {
        kind: "duplicate",
        existingId: existing.id,
        reason: "PublishedContent already exists for this (contentType, slug)",
      };
    }
    let repubError: unknown = null;
    const repub = await prisma.publishedContent
      .update({ where: { id: existing.id }, data: republishData })
      .catch((e) => {
        repubError = e;
        return null;
      });
    if (!repub) {
      return persistBlocked("failed to update existing row to published", repubError);
    }
    if (!input.skipPostPublishSideEffects) {
      await postPublishSideEffects(prisma, input, repub.id, route);
    }
    return {
      kind: "published",
      publishedContentId: repub.id,
      slug: input.slug,
      route,
      reason: "republished existing row",
    };
  }

  // 4b. The checklist item may already own a PublishedContent row under a
  // DIFFERENT slug (PublishedContent.checklistItemId is unique): e.g. the web
  // pipeline published it under the slug derived from the extracted title
  // while the curated registry uses the canonical slug. Creating a second row
  // would violate the unique index on every pass, forever ("publish_persist_
  // failed" each time). Resolve it here instead.
  const byItem = await safeQuery(() =>
    prisma.publishedContent.findUnique({
      where: { checklistItemId: input.contentId },
      select: { id: true, slug: true, isPublished: true, contentType: true },
    }),
  );
  if (byItem && byItem.slug !== input.slug) {
    const liveKey = `${String(byItem.contentType)}/${byItem.slug}`;
    if (byItem.isPublished) {
      if (!input.allowUpdate || String(byItem.contentType) !== input.contentType) {
        await writeAdminWorkerLog(prisma, {
          category: "PUBLISHING",
          severity: "WARN",
          eventName: "publish_slug_mismatch",
          message: `Checklist item ${input.contentId} is already published as ${liveKey}; requested slug ${input.contentType}/${input.slug} not created (slug mismatch — pass allowUpdate to rename).`,
          contentType: input.contentType,
          relatedEntityId: byItem.id,
          safeMetadata: { liveSlug: byItem.slug, requestedSlug: input.slug },
        }).catch(() => undefined);
        return {
          kind: "duplicate",
          existingId: byItem.id,
          reason: `checklist item already published as ${liveKey} (slug mismatch with ${input.slug})`,
        };
      }
      // Rename through the protection gate (snapshot + version bump), then
      // move the slug. The old URL stops resolving, so this is only done when
      // the caller explicitly asked for it.
      const { applyProtectedContentUpdate } = await import("./content-protection");
      const upd = await applyProtectedContentUpdate(prisma, {
        contentId: byItem.id,
        proposedPayload: (payload as Record<string, unknown>) ?? {},
        proposedTitle: input.title,
        proposedSubtitle: publishedSubtitle,
        reason: `slug rename ${byItem.slug} → ${input.slug} (allowUpdate)`,
        allowReplace: true,
        qualityScore: input.finalScore,
        evidenceCount: Math.max(citations.length, input.hasSourceEvidence ? 1 : 0),
      });
      if (upd.blocked) {
        return { kind: "blocked", blockedBy: "protection", reason: upd.reason };
      }
      let renameError: unknown = null;
      const renamed = await prisma.publishedContent
        .update({ where: { id: byItem.id }, data: { slug: input.slug } })
        .catch((e) => {
          renameError = e;
          return null;
        });
      if (!renamed) {
        return persistBlocked(`failed to rename ${liveKey} to slug ${input.slug}`, renameError);
      }
      // The old address keeps leading here (also written by migration 0090's trigger).
      await recordSlugRename(
        { contentType: byItem.contentType, oldSlug: byItem.slug, id: byItem.id },
        prisma,
      ).catch(() => undefined);
      await writeAdminWorkerLog(prisma, {
        category: "PUBLISHING",
        severity: "INFO",
        eventName: "publish_slug_renamed",
        message: `Renamed ${liveKey} → ${input.contentType}/${input.slug} (protected update: ${upd.reason}).`,
        contentType: input.contentType,
        relatedEntityId: byItem.id,
      }).catch(() => undefined);
      if (!input.skipPostPublishSideEffects) {
        await postPublishSideEffects(prisma, input, byItem.id, route);
      }
      return {
        kind: "published",
        publishedContentId: byItem.id,
        slug: input.slug,
        route,
        reason: `renamed existing row from ${byItem.slug}`,
      };
    }
    // Unpublished row under the old slug: republish it under the requested
    // slug — no live URL is affected and the (contentType, slug) pair is free.
    let repubError: unknown = null;
    const repub = await prisma.publishedContent
      .update({ where: { id: byItem.id }, data: { ...republishData, slug: input.slug } })
      .catch((e) => {
        repubError = e;
        return null;
      });
    if (!repub) {
      return persistBlocked(`failed to republish ${liveKey} under slug ${input.slug}`, repubError);
    }
    await recordSlugRename(
      { contentType: byItem.contentType, oldSlug: byItem.slug, id: byItem.id },
      prisma,
    ).catch(() => undefined);
    if (!input.skipPostPublishSideEffects) {
      await postPublishSideEffects(prisma, input, repub.id, route);
    }
    return {
      kind: "published",
      publishedContentId: repub.id,
      slug: input.slug,
      route,
      reason: `republished existing row (slug ${byItem.slug} → ${input.slug})`,
    };
  }

  // 5. Persist a new PublishedContent row. The descriptive subtitle is generated
  // and stored at publish time (rendered under the title on the public page).
  let createError: unknown = null;
  const created = await prisma.publishedContent
    .create({
      data: {
        checklistItemId: input.contentId,
        contentType: input.contentType as never,
        slug: input.slug,
        title: input.title,
        subtitle: publishedSubtitle,
        payload,
        authorityLevel: input.authorityLevel as never,
        isPublished: true,
        publishedAt: new Date(),
        contentChecksum,
        version: 1,
        ...derived,
      },
    })
    .catch((e) => {
      createError = e;
      void writeAdminWorkerLog(prisma, {
        category: "PUBLISHING",
        severity: "ERROR",
        eventName: "publish_persist_failed",
        message: `Persistence failed for ${input.contentType}/${input.slug}: ${(e as Error).message}`,
        contentType: input.contentType,
      });
      return null;
    });

  if (!created) {
    return persistBlocked("PublishedContent create() failed", createError);
  }

  if (!input.skipPostPublishSideEffects) {
    await postPublishSideEffects(prisma, input, created.id, route);
  }

  return {
    kind: "published",
    publishedContentId: created.id,
    slug: input.slug,
    route,
    reason: `published with finalScore=${input.finalScore.toFixed(2)}`,
  };
}

/**
 * Fill in the Latin / Greek the worker can build itself for a PRAYER payload
 * that is missing one. Uses the deterministic liturgical translation engine,
 * which only ever emits authentic received text (whole-prayer match or
 * fully-resolved authoritative segments) — never a fabricated/guessed text. A
 * curated or already-present translation is never overwritten, and a prayer the
 * engine cannot translate faithfully is returned unchanged.
 */
async function enrichPrayerLanguages(
  contentType: string,
  payload: Prisma.InputJsonValue,
): Promise<Prisma.InputJsonValue> {
  if (contentType !== "PRAYER") return payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
  const p = payload as Record<string, unknown>;
  const hasLatin = typeof p.latin === "string" && p.latin.trim().length > 0;
  const hasGreek = typeof p.greek === "string" && p.greek.trim().length > 0;
  if (hasLatin && hasGreek) return payload;
  const english =
    typeof p.body === "string" ? p.body : typeof p.prayerText === "string" ? p.prayerText : "";
  if (!english.trim()) return payload;

  const { translatePrayerLanguages } = await import("./prayer-translator");
  const t = translatePrayerLanguages(english);
  if ((hasLatin || !t.latin) && (hasGreek || !t.greek)) return payload;
  return {
    ...p,
    ...(!hasLatin && t.latin ? { latin: t.latin } : {}),
    ...(!hasGreek && t.greek ? { greek: t.greek } : {}),
  } as Prisma.InputJsonValue;
}

async function postPublishSideEffects(
  prisma: PrismaClient,
  input: PublishOrchestratorInput,
  publishedContentId: string,
  route: string,
): Promise<void> {
  // Update content goals so the gap closes immediately.
  await refreshContentGoals(prisma).catch(() => undefined);

  // Request search + sitemap + cache refresh through the repair module.
  const { flagSearchRefresh, flagSitemapRefresh, flagCacheRefresh } = await import("./repair");
  await Promise.all([
    flagSearchRefresh(prisma).catch(() => undefined),
    flagSitemapRefresh(prisma).catch(() => undefined),
    flagCacheRefresh(prisma, `${input.contentType}:${input.slug}`).catch(() => undefined),
  ]);

  await writeAdminWorkerLog(prisma, {
    category: "PUBLISHING",
    severity: "INFO",
    eventName: "publish_orchestrator_succeeded",
    message: `Published ${input.contentType}/${input.slug} → ${route} (finalScore=${input.finalScore.toFixed(2)}).`,
    contentType: input.contentType,
    relatedEntityId: publishedContentId,
    safeMetadata: {
      finalScore: input.finalScore,
      threshold: input.isDoctrinallySensitive
        ? CONFIDENCE_THRESHOLDS.publishDoctrinal
        : CONFIDENCE_THRESHOLDS.publish,
      verifier: input.verifier
        ? {
            publishAllowed: input.verifier.publishAllowed,
            blockingSensitiveFields: input.verifier.blockingSensitiveFields,
          }
        : null,
    },
  }).catch(() => undefined);

  // Spec §45: record the marquee reasoning edge — "publish allowed
  // because strict QA and quality score passed" — so the Worker
  // Reasoning view can show why this item went public.
  await recordReasoningEdge(prisma, {
    contentType: input.contentType,
    contentId: input.contentId,
    from: { type: "QUALITY_SCORE", id: input.contentId, label: input.title },
    to: { type: "PUBLISHED_CONTENT", id: publishedContentId, label: input.slug },
    relation: "PUBLISH_ALLOWED_BECAUSE",
    explanation: `strict QA passed and quality score ${input.finalScore.toFixed(2)} cleared the ${input.contentType} threshold${
      input.isDoctrinallySensitive ? " (doctrinally sensitive: verifier signed off)" : ""
    }`,
    confidence: input.confidence,
  }).catch(() => undefined);
}

/**
 * The refusal for a checklist item that a person, or a withdrawal migration such as
 * 0065, has rejected; null when the item may publish. The admin checklist's rebuild
 * re-approves an item, and that is the way back. A database error is not a verdict
 * on the item, so it blocks retryably: a blip must not put a withdrawn page back.
 */
async function refuseRejectedItem(
  prisma: PrismaClient,
  input: PublishOrchestratorInput,
  checklistItemId: string | null | undefined,
): Promise<OrchestratorResult | null> {
  if (!checklistItemId) return null;
  let item: { approvalStatus: string } | null | undefined;
  try {
    // A partial client (a script's, a unit test's) has no checklist to consult.
    item = await prisma.checklistItem?.findUnique?.({
      where: { id: checklistItemId },
      select: { approvalStatus: true },
    });
  } catch {
    return {
      kind: "blocked",
      blockedBy: "rejected-item",
      retryable: true,
      reason: "the checklist item's status could not be read (database error)",
    };
  }
  if (item?.approvalStatus !== "REJECTED") return null;
  const reason = `checklist item ${checklistItemId} is rejected; it stays unpublished until a person restores it`;
  await logBlocked(prisma, input, reason);
  return { kind: "blocked", blockedBy: "rejected-item", reason };
}

async function logBlocked(
  prisma: PrismaClient,
  input: PublishOrchestratorInput,
  reason: string,
): Promise<void> {
  await writeAdminWorkerLog(prisma, {
    category: "PUBLISHING",
    severity: "WARN",
    eventName: "publish_orchestrator_blocked",
    message: `Publish blocked for ${input.contentType}/${input.slug}: ${reason}`,
    contentType: input.contentType,
    safeMetadata: {
      finalScore: input.finalScore,
      qaPassed: input.qaPassed,
      hasSourceEvidence: input.hasSourceEvidence,
      isDoctrinallySensitive: input.isDoctrinallySensitive,
      verifier: input.verifier ? input.verifier.summary : null,
    },
  }).catch(() => undefined);

  // Spec §44/§48: record why publish was blocked so the decision is
  // explainable later in the Worker Reasoning view.
  await recordReasoningEdge(prisma, {
    contentType: input.contentType,
    contentId: input.contentId,
    from: { type: "QUALITY_SCORE", id: input.contentId, label: input.title },
    to: { type: "PUBLISHED_CONTENT", label: input.slug },
    relation: "PUBLISH_BLOCKED_BECAUSE",
    explanation: reason,
    confidence: input.confidence,
  }).catch(() => undefined);
}

/**
 * Safety reasons that can never be repaired by re-extracting the same page:
 * the content itself is not what it claims to be. Everything else is routed
 * to repair (a different extraction may fix it) while an artifact exists.
 */
const HARD_SAFETY_REASONS: ReadonlySet<SafetyBlockReason> = new Set<SafetyBlockReason>([
  "incomplete_prayer",
  "no_source_evidence",
  "livestream",
  "event_page",
  "store_page",
  "donation_page",
]);

/**
 * Validate a payload against its content schema and return it with the zod
 * defaults applied. Keys the schema does not declare are kept (zod strips
 * them from the parsed copy only). A type with no registered schema fails.
 */
function validatePublishPayload(
  contentType: string,
  payload: unknown,
): { ok: true; payload: Record<string, unknown> } | { ok: false; errors: string[] } {
  try {
    const v = validatePayload(contentType as ChecklistContentType, payload);
    if (!v.ok) return { ok: false, errors: v.errors };
    const base =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : {};
    return { ok: true, payload: { ...base, ...v.data } };
  } catch {
    return { ok: false, errors: [`no content schema for ${contentType}`] };
  }
}

/**
 * Prisma error codes that are a verdict about the write itself: a unique /
 * foreign-key / null / length constraint the row breaks. Retrying the same
 * write reproduces them, so they are permanent. Everything else (connection
 * loss, pool or statement timeout, a serialization conflict, an unknown error)
 * is treated as transient: the cost of a bounded retry is one more attempt,
 * while a wrong REJECTED discards a complete, QA-passed package for good.
 */
const PERMANENT_DB_ERROR_CODES: ReadonlySet<string> = new Set([
  "P2000", // value too long for the column
  "P2002", // unique constraint
  "P2003", // foreign key constraint
  "P2004", // database constraint
  "P2005", // invalid stored value for the field type
  "P2006", // invalid value for the field
  "P2007", // data validation error
  "P2011", // null constraint
  "P2012", // missing required value
]);

export function isPermanentDbError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && PERMANENT_DB_ERROR_CODES.has(code);
}

/** A failed PublishedContent write, classified transient or permanent. */
function persistBlocked(reason: string, err: unknown): OrchestratorResult {
  const permanent = isPermanentDbError(err);
  const code = (err as { code?: unknown } | null)?.code;
  return {
    kind: "blocked",
    blockedBy: "persist",
    retryable: !permanent,
    reason: permanent && typeof code === "string" ? `${reason} (${code})` : reason,
  };
}

/**
 * Typed reason code for a publish the orchestrator refused for good, keyed by
 * `blockedBy`. The dispatcher stamps it on the REJECTED artifact so a rejection
 * can be counted and filtered by cause rather than by free text.
 */
const PUBLISH_REJECTION_CODES: Readonly<Record<string, string>> = {
  "strict-qa": "STRICT_QA_FAILED",
  safety: "PUBLISH_SAFETY",
  proof: "PROOF_CONFLICT",
  verifier: "VERIFIER_BLOCKED",
  gate: "PUBLISH_GATE",
  "quality-score": "QUALITY_SCORE_BELOW_THRESHOLD",
  route: "NO_PUBLIC_ROUTE",
  canonical_max: "CANONICAL_MAX",
  protection: "PROTECTED_UPDATE_REFUSED",
  persist: "PERSIST_CONSTRAINT",
  "rejected-item": "CHECKLIST_ITEM_REJECTED",
};

export function publishRejectionCode(blockedBy: string): string {
  return PUBLISH_REJECTION_CODES[blockedBy] ?? "PUBLISH_BLOCKED";
}

/** Run a query that may not exist on a partial client; a throw is `null`. */
async function safeQuery<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

/** Citation / source URLs carried by the payload (strings or `{ url }`). */
export function collectCitations(payload: Record<string, unknown> | null): string[] {
  if (!payload) return [];
  const out = new Set<string>();
  for (const key of ["citations", "sources", "sourceUrls"]) {
    const v = payload[key];
    if (!Array.isArray(v)) continue;
    for (const item of v) {
      if (typeof item === "string" && item.trim()) out.add(item.trim());
      else if (item && typeof item === "object") {
        const u =
          (item as { url?: unknown; href?: unknown }).url ?? (item as { href?: unknown }).href;
        if (typeof u === "string" && u.trim()) out.add(u.trim());
      }
    }
  }
  const single = payloadSourceUrl(payload);
  if (single) out.add(single);
  return [...out];
}

function payloadSourceUrl(payload: Record<string, unknown> | null): string | undefined {
  const u = payload?.sourceUrl;
  return typeof u === "string" && u.trim() ? u.trim() : undefined;
}

function payloadBodyText(payload: Record<string, unknown> | null): string | undefined {
  for (const key of ["prayerText", "body", "text", "description", "summary"]) {
    const v = payload?.[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

/**
 * Evidence for the brain's proof packet, built from what the package actually
 * carries. Agreements come from the cross-source verifier (one per stored
 * verification row, or one for a plain sign-off) or, for a type published
 * without one, from the independent pages that confirmed it (one per source);
 * a verifier conflict is the one unresolved contradiction the proof must see.
 * The authorities are the item's own source's and each corroborating page's
 * registry level — a host trusted only by name-pattern inference counts as
 * COMMUNITY. Without the corroboration a proof-gated type with no verifier
 * (DEVOTION, LITURGICAL, POPE) always had 0 agreements and only its own host's
 * authority, so its proof could never hold however well it was sourced.
 */
export function buildProofEvidence(
  input: Pick<PublishOrchestratorInput, "authorityLevel" | "verifier" | "corroboratingSources">,
  citations: string[],
): NonNullable<import("./proof-publishing").SensitivePublishInput["evidence"]> {
  const rows = input.verifier?.verificationRowIds?.length ?? 0;
  const verified = input.verifier ? Math.max(rows, input.verifier.publishAllowed ? 1 : 0) : 0;
  // One agreement per corroborating SOURCE (two pages of one site are one).
  const corroboratingHosts = new Map<string, string>();
  for (const url of input.corroboratingSources ?? []) {
    const key = citationSourceKey(url);
    if (!key || corroboratingHosts.has(key)) continue;
    corroboratingHosts.set(key, new URL(url).hostname.toLowerCase());
  }
  const authorities = [
    brainAuthorityLevel(input.authorityLevel),
    ...[...corroboratingHosts.values()].map((host) =>
      brainAuthorityLevel(authorityLevelForHost(host) ?? "COMMUNITY"),
    ),
  ];
  return {
    sources: citations,
    authorities: [...new Set(authorities)],
    citations,
    agreements: Math.max(verified, corroboratingHosts.size),
    conflicts: input.verifier?.hasConflict ? ["cross-source verifier reported a conflict"] : [],
  };
}

/**
 * The brain's proof ladder (intelligence/operations/proof.py) names the
 * liturgical-book rung "LITURGICAL"; SourceAuthorityLevel calls it
 * LITURGICAL_BOOK (icel.org). Sent unmapped it ranked -1 — below COMMUNITY —
 * so Roman-Missal-sourced content always failed the proof's authority
 * condition. Every other level shares its name on both sides.
 */
function brainAuthorityLevel(level: string): string {
  return level === "LITURGICAL_BOOK" ? "LITURGICAL" : level;
}

/**
 * Distinct sources among the citations, and how many of them are TRUSTED — a
 * host on the approved authority registry (or the Holy See's .va domain) at a
 * level above COMMUNITY. A host trusted only by name-pattern inference is not
 * counted. The doctrinal invariant (≥2 trusted sources) used to be fed the raw
 * citation count: any two URLs passed it, and a web artifact — whose source
 * URL lived on the source read, not in the payload — always counted zero.
 */
export function countCitedSources(citations: string[]): { sources: number; trusted: number } {
  const keys = new Map<string, string>();
  for (const c of citations) {
    const key = citationSourceKey(c);
    if (!key || keys.has(key)) continue;
    let host = key;
    try {
      host = new URL(c).hostname.toLowerCase();
    } catch {
      // keep the key
    }
    keys.set(key, host);
  }
  let trusted = 0;
  for (const host of keys.values()) {
    const level = authorityLevelForHost(host);
    if (level !== null && level !== "COMMUNITY") trusted += 1;
  }
  return { sources: keys.size, trusted };
}

/** Field state for the brain's logic-rule invariants. */
export function buildInvariantState(
  input: Pick<
    PublishOrchestratorInput,
    "contentType" | "title" | "slug" | "authorityLevel" | "isDoctrinallySensitive"
  >,
  citations: string[],
  sourceUrl: string | undefined,
  payload: Record<string, unknown> | null,
): Record<string, unknown> {
  const documentType =
    (typeof payload?.documentType === "string" && payload.documentType) ||
    (typeof payload?.kind === "string" && payload.kind) ||
    (typeof payload?.contentSubtype === "string" && payload.contentSubtype) ||
    undefined;
  const counted = countCitedSources(citations);
  return {
    contentType: input.contentType,
    sensitive: input.isDoctrinallySensitive,
    title: input.title,
    authority: input.authorityLevel,
    trustedSourceCount: counted.trusted,
    sourceCount: counted.sources,
    citation: citations[0],
    sourceUrl: sourceUrl ?? citations[0],
    route: publicRouteFor(input.contentType, input.slug).slugPath,
    publicContentType: input.contentType,
    ...(documentType ? { documentType } : {}),
  };
}

/**
 * Spec §6: source-authority factor used to bias sourceAuthorityScore
 * by where the content was sourced. VATICAN is the unconditional
 * baseline (1.0); magisterial texts and the bishops' conference are
 * slightly deboosted; diocesan, then publisher / order / academic, then
 * community sources are deboosted further so the geometric mean reflects
 * the actual authority of the sources backing the publish.
 *
 * Keyed on the real SourceAuthorityLevel values. It used to switch on
 * MAGISTERIUM / CONFERENCE / PARISH, which are not enum values, so USCCB,
 * CATECHISM and LITURGICAL_BOOK fell to the 0.85 default — below DIOCESAN
 * (0.88) — and doctrinal content from usccb.org or the Catechism that
 * passed strict QA could still fail the ContentQualityScore.
 */
export function sourceAuthorityFactor(authorityLevel: string): number {
  switch (authorityLevel) {
    case "VATICAN":
      return 1.0;
    case "CATECHISM":
    case "LITURGICAL_BOOK":
    case "USCCB":
      return 0.95;
    case "DIOCESAN":
      return 0.88;
    case "COMMUNITY":
      return 0.78;
    // RELIGIOUS_ORDER, TRUSTED_PUBLISHER, ACADEMIC.
    default:
      return 0.85;
  }
}

/**
 * Spec §6: verification-evidence-strength factor used to bias
 * validationScore by how much stored verification evidence actually
 * confirmed the package. Missing required fields drop the factor
 * proportionally; a clean publish-allowed outcome is full strength.
 */
function verificationEvidenceStrength(verifier?: VerifierOutcome): number {
  if (!verifier) return 1.0;
  if (verifier.publishAllowed) return 1.0;
  const missing = verifier.missingRequired?.length ?? 0;
  const blocking = verifier.blockingSensitiveFields?.length ?? 0;
  // Each missing / blocking field deducts 25% from the factor;
  // floors at 0.1 so the geometric mean still reflects partial work.
  return Math.max(0.1, 1 - 0.25 * (missing + blocking));
}

/**
 * Render-side helper: explain why a content row is currently public
 * (or not). Used by the admin item-detail page to answer the
 * spec §13 question "explain why an item is public / blocked".
 */
export async function explainPublishStatus(
  prisma: PrismaClient,
  opts: { contentType: string; slug: string },
): Promise<{
  isPublished: boolean;
  publishedAt: Date | null;
  reason: string;
  lastDecision: string | null;
}> {
  const row = await prisma.publishedContent
    .findFirst({
      where: { contentType: opts.contentType as never, slug: opts.slug },
      select: { isPublished: true, publishedAt: true },
    })
    .catch(() => null);
  // Every orchestrator log line names the item as `<TYPE>/<slug>`; without
  // that filter the panel showed the newest decision for the whole TYPE.
  const decision = await prisma.adminWorkerLog
    .findFirst({
      where: {
        category: "PUBLISHING",
        contentType: opts.contentType,
        message: { contains: `${opts.contentType}/${opts.slug}` },
      },
      orderBy: { createdAt: "desc" },
      select: { message: true },
    })
    .catch(() => null);
  return {
    isPublished: !!row?.isPublished,
    publishedAt: row?.publishedAt ?? null,
    reason: row?.isPublished
      ? "PublishedContent row exists and isPublished=true."
      : "No public row.",
    lastDecision: decision?.message ?? null,
  };
}
