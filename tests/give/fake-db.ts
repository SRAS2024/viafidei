/**
 * An in-memory stand-in for the four tables gifts use, with just the Prisma calls the
 * give modules make (where: equality, in, not, gt/gte/lt/lte, OR; data: increment;
 * createMany skipDuplicates on the unique key). Enough to run the guard, the intent
 * flow and the reconciliation without a database.
 */

type Row = Record<string, unknown>;

function compare(value: unknown, cond: unknown): boolean {
  if (cond === null) return value === null || value === undefined;
  if (cond instanceof Date) return value instanceof Date && value.getTime() === cond.getTime();
  if (typeof cond !== "object") return value === cond;
  const c = cond as Record<string, unknown>;
  for (const [op, arg] of Object.entries(c)) {
    const v = value instanceof Date ? value.getTime() : value;
    const a = arg instanceof Date ? arg.getTime() : arg;
    switch (op) {
      case "in":
        if (!(arg as unknown[]).includes(value)) return false;
        break;
      case "not":
        if (arg === null ? value === null || value === undefined : value === arg) return false;
        break;
      case "gt":
        if (!((v as number) > (a as number))) return false;
        break;
      case "gte":
        if (!((v as number) >= (a as number))) return false;
        break;
      case "lt":
        if (!((v as number) < (a as number))) return false;
        break;
      case "lte":
        if (!((v as number) <= (a as number))) return false;
        break;
      case "startsWith":
        if (typeof value !== "string" || !value.startsWith(arg as string)) return false;
        break;
      default:
        return false;
    }
  }
  return true;
}

export function matches(row: Row, where: Row = {}): boolean {
  for (const [key, cond] of Object.entries(where)) {
    if (key === "OR") {
      if (!(cond as Row[]).some((w) => matches(row, w))) return false;
      continue;
    }
    if (!compare(row[key], cond)) return false;
  }
  return true;
}

function applyData(row: Row, data: Row): void {
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (
      value &&
      typeof value === "object" &&
      !(value instanceof Date) &&
      "increment" in (value as Row)
    ) {
      row[key] = ((row[key] as number) ?? 0) + ((value as { increment: number }).increment ?? 0);
    } else {
      row[key] = value;
    }
  }
  row.updatedAt = new Date();
}

function table(options: {
  unique: string[];
  defaults: (data: Row) => Row;
  include?: (row: Row) => Row;
}) {
  const rows: Row[] = [];
  const find = (where: Row) => rows.find((row) => matches(row, where)) ?? null;
  const out = (row: Row | null, include?: unknown) =>
    row ? (include && options.include ? { ...row, ...options.include(row) } : { ...row }) : null;
  return {
    rows,
    async create({ data }: { data: Row }) {
      const row = { ...options.defaults(data), ...data };
      for (const key of options.unique) {
        if (row[key] !== null && row[key] !== undefined && rows.some((r) => r[key] === row[key])) {
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        }
      }
      rows.push(row);
      return { ...row };
    },
    async createMany({ data, skipDuplicates }: { data: Row[]; skipDuplicates?: boolean }) {
      let count = 0;
      for (const item of data) {
        const row = { ...options.defaults(item), ...item };
        const dup = options.unique.some(
          (key) =>
            row[key] !== undefined && row[key] !== null && rows.some((r) => r[key] === row[key]),
        );
        if (dup) {
          if (skipDuplicates) continue;
          throw new Error("Unique constraint failed");
        }
        rows.push(row);
        count += 1;
      }
      return { count };
    },
    async findUnique({ where, include }: { where: Row; include?: unknown }) {
      return out(find(where), include);
    },
    async findFirst({ where }: { where: Row }) {
      return out(find(where));
    },
    async findMany(
      args: { where?: Row; take?: number; include?: unknown; orderBy?: unknown } = {},
    ) {
      let found = rows.filter((row) => matches(row, args.where ?? {}));
      if (args.orderBy) {
        const order = (Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy]) as Array<
          Record<string, "asc" | "desc">
        >;
        found = [...found].sort((a, b) => {
          for (const o of order) {
            const [key, dir] = Object.entries(o)[0]!;
            const av = a[key] instanceof Date ? (a[key] as Date).getTime() : (a[key] as string);
            const bv = b[key] instanceof Date ? (b[key] as Date).getTime() : (b[key] as string);
            if (av < bv) return dir === "asc" ? -1 : 1;
            if (av > bv) return dir === "asc" ? 1 : -1;
          }
          return 0;
        });
      }
      if (args.take !== undefined) found = found.slice(0, args.take);
      return found.map((row) => out(row, args.include)!);
    },
    async count({ where }: { where?: Row } = {}) {
      return rows.filter((row) => matches(row, where ?? {})).length;
    },
    async update({ where, data }: { where: Row; data: Row }) {
      const row = find(where);
      if (!row) throw new Error("Record to update not found");
      applyData(row, data);
      return { ...row };
    },
    async deleteMany({ where }: { where?: Row } = {}) {
      let count = 0;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (matches(rows[i]!, where ?? {})) {
          rows.splice(i, 1);
          count += 1;
        }
      }
      return { count };
    },
    async aggregate({
      where,
      _sum,
    }: {
      where?: Row;
      _count?: unknown;
      _sum: Record<string, boolean>;
    }) {
      const found = rows.filter((row) => matches(row, where ?? {}));
      const sums: Record<string, number | null> = {};
      for (const key of Object.keys(_sum)) {
        sums[key] = found.length ? found.reduce((s, r) => s + ((r[key] as number) ?? 0), 0) : null;
      }
      return { _count: { _all: found.length }, _sum: sums };
    },
  };
}

let seq = 0;

export function fakeGiveDb() {
  const donationRefund = table({
    unique: ["id", "stripeRefundId", "requestKey"],
    defaults: () => ({
      createdAt: new Date(),
      updatedAt: new Date(),
      stripeRefundId: null,
      requestKey: null,
      reason: null,
    }),
  });
  const donation = table({
    unique: ["id", "stripePaymentIntentId"],
    defaults: () => ({
      stripePaymentIntentId: null,
      stripeChargeId: null,
      status: "created",
      currency: "usd",
      method: null,
      cardBrand: null,
      stripeFeeCents: null,
      netCents: null,
      refundedCents: 0,
      disputed: false,
      disputeStatus: null,
      disputedCents: 0,
      receiptRequested: false,
      emailHash: null,
      cardHash: null,
      riskFlag: false,
      failureCount: 0,
      succeededAt: null,
      reconciledAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    include: (row) => ({
      refunds: donationRefund.rows.filter((r) => r.donationId === row.id).map((r) => ({ ...r })),
    }),
  });
  const giftRiskEvent = table({
    unique: ["eventKey"],
    defaults: () => ({ id: `ev${(seq += 1)}`, createdAt: new Date(), giftCents: null }),
  });
  const financeAuditEvent = table({
    unique: ["id"],
    defaults: () => ({ id: `audit${(seq += 1)}`, createdAt: new Date() }),
  });
  return { donation, donationRefund, giftRiskEvent, financeAuditEvent };
}

export type FakeGiveDb = ReturnType<typeof fakeGiveDb>;

/** A stand-in for api.stripe.com: each call is recorded with its decoded form body. */
export type StripeCall = {
  method: string;
  path: string;
  params: URLSearchParams;
  headers: Record<string, string>;
};

export function fakeStripe(
  handler: (call: StripeCall) => { status: number; body: unknown } | undefined,
) {
  const calls: StripeCall[] = [];
  const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [
        k.toLowerCase(),
        v,
      ]),
    );
    const params =
      init?.method === "POST" ? new URLSearchParams(String(init.body ?? "")) : url.searchParams;
    const call = { method: init?.method ?? "GET", path: url.pathname, params, headers };
    calls.push(call);
    const answer = handler(call) ?? {
      status: 404,
      body: { error: { type: "invalid_request_error" } },
    };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { calls, fetchImpl };
}
