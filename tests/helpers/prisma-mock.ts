import { vi } from "vitest";

// A minimal hand-rolled Prisma mock. We only mock the surface area the auth
// and rate-limit modules actually call. Tests reach in and re-program the
// individual `mockResolvedValue` / `mockImplementation` per case.

type Mock = ReturnType<typeof vi.fn>;

type Crud = {
  create: Mock;
  createMany: Mock;
  findFirst: Mock;
  findUnique: Mock;
  findMany: Mock;
  update: Mock;
  updateMany: Mock;
  upsert: Mock;
  delete: Mock;
  deleteMany: Mock;
  count: Mock;
  aggregate: Mock;
  groupBy: Mock;
};

function createCrud(): Crud {
  return {
    // Always a promise, as the real client's is: a caller may `.catch` what it refuses.
    create: vi.fn(async () => undefined),
    createMany: vi.fn().mockResolvedValue({ count: 0 }),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
    groupBy: vi.fn().mockResolvedValue([]),
  };
}

export type PrismaMock = {
  user: {
    create: Mock;
    findUnique: Mock;
    update: Mock;
    updateMany: Mock;
    count: Mock;
  };
  passwordResetToken: {
    create: Mock;
    findUnique: Mock;
    findFirst: Mock;
    update: Mock;
    updateMany: Mock;
    deleteMany: Mock;
  };
  emailVerificationToken: {
    create: Mock;
    findUnique: Mock;
    findMany: Mock;
    update: Mock;
    updateMany: Mock;
    deleteMany: Mock;
  };
  session: Crud;
  appSession: Crud;
  knownSignInDevice: Crud;
  memberSignIn: Crud;
  memberAction: Crud;
  contentSlugAlias: Crud;
  rateLimitBucket: {
    deleteMany: Mock;
    count: Mock;
    findUnique: Mock;
    updateMany: Mock;
  };
  // Content-side models. All public content lives in PublishedContent
  // since migration 0025_drop_legacy_system.
  adminAuditLog: Crud;
  tag: Crud;
  entityTag: Crud;
  profile: Crud;
  journalEntry: Crud;
  goal: Crud;
  goalChecklistItem: Crud;
  milestone: Crud;
  userSavedContent: Crud;
  publishedContent: Crud;
  contentTypePause: Crud;
  workerHeartbeat: Crud;
  adminNotificationState: Crud;
  errorLog: Crud;
  // Added in 0017_security_event_and_banned_device.
  securityEvent: Crud;
  bannedDevice: Crud;
  // Added in 0021_developer_audit.
  diagnosticSnapshot: Crud;
  adminActionLog: Crud;
  adminUser: Crud;
  adminAccessToken: Crud;
  supportAvailability: Crud;
  $transaction: Mock;
  $queryRaw: Mock;
  $executeRaw: Mock;
  $queryRawUnsafe: Mock;
};

export function createPrismaMock(): PrismaMock {
  return {
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    passwordResetToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    emailVerificationToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    session: createCrud(),
    appSession: createCrud(),
    knownSignInDevice: createCrud(),
    memberSignIn: createCrud(),
    memberAction: createCrud(),
    contentSlugAlias: createCrud(),
    rateLimitBucket: {
      findUnique: vi.fn().mockResolvedValue(null),
      // Default to resolved-promise return values so the
      // probabilistic background prune call inside rateLimit() never
      // throws synchronously when a test forgets to re-arm the mock.
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      count: vi.fn().mockResolvedValue(0),
      // A sign-in gives back its place in the connection's count (releaseRateLimit).
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    adminAuditLog: createCrud(),
    tag: createCrud(),
    entityTag: createCrud(),
    profile: createCrud(),
    journalEntry: createCrud(),
    goal: createCrud(),
    goalChecklistItem: createCrud(),
    milestone: createCrud(),
    userSavedContent: createCrud(),
    publishedContent: createCrud(),
    contentTypePause: createCrud(),
    workerHeartbeat: createCrud(),
    adminNotificationState: createCrud(),
    errorLog: createCrud(),
    securityEvent: createCrud(),
    bannedDevice: createCrud(),
    diagnosticSnapshot: createCrud(),
    adminActionLog: createCrud(),
    adminUser: createCrud(),
    adminAccessToken: createCrud(),
    supportAvailability: createCrud(),
    // Default $transaction implementation just resolves the array of
    // promises so tests that don't override it still get sane behavior.
    $transaction: vi.fn(async (ops: unknown) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      if (typeof ops === "function") return (ops as (tx: unknown) => unknown)({});
      return ops;
    }),
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRawUnsafe: vi.fn(),
  };
}

// Singleton — both `@/lib/db` and `../db/client` resolve to the same mock so
// modules that import from either path see the same behavior in tests.
export const prismaMock: PrismaMock = createPrismaMock();

export function resetPrismaMock(): void {
  for (const model of Object.values(prismaMock)) {
    if (typeof model === "function") {
      (model as Mock).mockReset();
      continue;
    }
    if (model && typeof model === "object") {
      for (const fn of Object.values(model)) {
        if (typeof fn === "function") (fn as Mock).mockReset();
      }
    }
  }
  // Re-install the default $transaction behavior after reset.
  prismaMock.$transaction.mockImplementation(async (ops: unknown) => {
    if (Array.isArray(ops)) return Promise.all(ops);
    if (typeof ops === "function") return (ops as (tx: unknown) => unknown)({});
    return ops;
  });
  // Default `createMany`/`groupBy` to safe empty responses so any code
  // path that fires-and-forgets a log write (DataManagementLog,
  // AdminAuditLog) is non-throwing in tests that don't reprogram them.
  for (const model of Object.values(prismaMock)) {
    if (model && typeof model === "object" && "createMany" in model) {
      (model as { createMany: Mock }).createMany.mockResolvedValue({ count: 0 });
    }
    if (model && typeof model === "object" && "groupBy" in model) {
      (model as { groupBy: Mock }).groupBy.mockResolvedValue([]);
    }
  }
  // Re-install the rateLimitBucket defaults so the rate-limit
  // module's probabilistic background pruning (which fires on ~0.5%
  // of calls) never throws synchronously in tests that haven't
  // re-armed the deleteMany mock.
  prismaMock.rateLimitBucket.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.rateLimitBucket.count.mockResolvedValue(0);
  prismaMock.rateLimitBucket.findUnique.mockResolvedValue(null);
  prismaMock.rateLimitBucket.updateMany.mockResolvedValue({ count: 0 });
}

/**
 * Transactions run on the mock itself, for a member whose row is there to be taken first
 * (src/lib/db/member.ts).
 */
export function runMemberTransactions(): void {
  prismaMock.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(prismaMock));
  prismaMock.$queryRaw.mockResolvedValue([{ id: "the member's row" }]);
}
