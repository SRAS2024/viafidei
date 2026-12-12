/**
 * The goals, steps and milestones tables in memory, for the parts of Prisma the goals and
 * milestones code uses: the same keys refused, the same order, the same dates moved, the
 * same rows gone with a deleted goal and the same links cleared. What two requests do at the
 * very same moment is for the real database (tests/integration/goals-and-milestones.test.ts).
 */
import { Prisma } from "@prisma/client";
import { vi } from "vitest";

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

export const store = {
  goals: [] as Row[],
  steps: [] as Row[],
  milestones: [] as Row[],
  /** Members whose account has been deleted: their row cannot be taken, nor pointed to. */
  deletedAccounts: [] as string[],
  clock: 0,
  next: 1,
};

/** Every write is a second after the one before it, so that an order by date is certain. */
const START = Date.UTC(2026, 11, 12, 9, 0, 0);

export function resetStore() {
  Object.assign(store, {
    goals: [],
    steps: [],
    milestones: [],
    deletedAccounts: [],
    clock: 0,
    next: 1,
  });
  // The code under test has the same clock: a time that it writes itself is in order too.
  vi.spyOn(Date, "now").mockImplementation(() => START + store.clock * 1000);
}

const now = () => new Date(START + store.clock++ * 1000);
const newId = () => `cmade${String(store.next++).padStart(20, "0")}`;

const refuse = (code: "P2002" | "P2003" | "P2025") => {
  throw new Prisma.PrismaClientKnownRequestError("refused", { code, clientVersion: "test" });
};

const matches = (row: Row, where: Where = {}): boolean =>
  Object.entries(where).every(([field, wanted]) => {
    if (wanted === undefined) return true;
    // Postgres does not even look for a text with a NUL in it.
    if (String(wanted).includes("\0")) throw new Error("invalid byte sequence: 0x00");
    if (field === "userId_slug") return matches(row, wanted as Where);
    const among = (wanted as { in?: unknown[] } | null)?.in;
    return among ? among.includes(row[field]) : row[field] === wanted;
  });

/** Postgres orders an enum by how it was declared. */
const ENUM_ORDER = ["SACRAMENT", "SPIRITUAL", "PERSONAL"];

function sorted(rows: Row[], orderBy: object | object[] = []) {
  const comparable = (value: unknown) =>
    value instanceof Date
      ? value.getTime()
      : ENUM_ORDER.includes(value as string)
        ? ENUM_ORDER.indexOf(value as string)
        : (value as string | number | null);
  return [...rows].sort((a, b) => {
    for (const clause of [orderBy].flat()) {
      const [field, how] = Object.entries(clause)[0]!;
      const { sort, nulls = "first" } = typeof how === "string" ? { sort: how } : how;
      const [x, y] = [comparable(a[field]), comparable(b[field])];
      if (x === y) continue;
      if (x === null || y === null) return (x === null) === (nulls === "first") ? -1 : 1;
      return (x < y ? -1 : 1) * (sort === "asc" ? 1 : -1);
    }
    return 0;
  });
}

/** Copies, as a database hands out: changing an answer changes nothing that is kept. */
const withSteps = (goal: Row) => ({
  ...goal,
  checklist: sorted(
    store.steps.filter((s) => s.goalId === goal.id),
    { sortOrder: "asc" },
  ).map((s) => ({ ...s })),
});

const page = <T>(rows: T[], { take, skip = 0 }: { take?: number; skip?: number }) =>
  rows.slice(skip, take === undefined ? undefined : skip + take);

type Args = { where?: Where; data: Where; orderBy?: object[]; take?: number; skip?: number };

function changeRow(rows: Row[], { where, data }: Args) {
  const row = rows.find((r) => matches(r, where)) ?? refuse("P2025")!;
  const sent = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
  return Object.assign(row, { updatedAt: now() }, sent);
}

function addRow(rows: Row[], data: Where, unique: string[][]) {
  if (store.deletedAccounts.includes(data.userId as string)) refuse("P2003");
  const at = now();
  const row: Row = { id: newId(), createdAt: at, updatedAt: at, ...data };
  const taken = (fields: string[]) =>
    rows.some((r) => fields.every((f) => row[f] !== null && r[f] === row[f]));
  if ([["id"], ...unique].some(taken)) refuse("P2002");
  rows.push(row);
  return row;
}

const goal = {
  findUnique: async ({ where }: Args) => {
    const row = store.goals.find((g) => matches(g, where));
    return row ? withSteps(row) : null;
  },
  findFirst: async ({ where }: Args) => {
    const row = store.goals.find((g) => matches(g, where));
    return row ? withSteps(row) : null;
  },
  findMany: async (args: Args) =>
    page(
      sorted(
        store.goals.filter((g) => matches(g, args.where)),
        args.orderBy,
      ),
      args,
    ).map(withSteps),
  groupBy: async ({ where }: Args) => {
    const counts = new Map<unknown, number>();
    for (const g of store.goals.filter((row) => matches(row, where))) {
      counts.set(g.status, (counts.get(g.status) ?? 0) + 1);
    }
    return [...counts].map(([status, n]) => ({ status, _count: { _all: n } }));
  },
  create: async ({ data }: Args) => {
    const { checklist, ...fields } = data as Where & {
      checklist?: { createMany: { data: Where[] } };
    };
    const row = addRow(
      store.goals,
      { status: "ACTIVE", completedAt: null, description: null, dueDate: null, ...fields },
      [],
    );
    for (const step of checklist?.createMany.data ?? []) {
      await goalChecklistItem.create({ data: { ...step, goalId: row.id } });
    }
    return withSteps(row);
  },
  update: async (args: Args) => withSteps(changeRow(store.goals, args)),
  deleteMany: async ({ where }: Args) => {
    const gone = store.goals.filter((g) => matches(g, where));
    store.goals = store.goals.filter((g) => !gone.includes(g));
    for (const { id } of gone) {
      store.steps = store.steps.filter((s) => s.goalId !== id);
      for (const m of store.milestones) if (m.goalId === id) m.goalId = null;
    }
    return { count: gone.length };
  },
};

const goalChecklistItem = {
  create: async ({ data }: Args) => ({
    ...addRow(store.steps, { isCompleted: false, ...data }, [["goalId", "sortOrder"]]),
  }),
  update: async (args: Args) => ({ ...changeRow(store.steps, args) }),
  delete: async ({ where }: Args) => {
    const row = store.steps.find((s) => matches(s, where)) ?? refuse("P2025")!;
    store.steps = store.steps.filter((s) => s !== row);
    return row;
  },
};

const milestone = {
  findUnique: async ({ where }: Args) => {
    const row = store.milestones.find((m) => matches(m, where));
    return row ? { ...row } : null;
  },
  findMany: async (args: Args) =>
    page(
      sorted(
        store.milestones.filter((m) => matches(m, args.where)),
        args.orderBy,
      ),
      args,
    ).map((m) => ({ ...m })),
  count: async ({ where }: Args) => store.milestones.filter((m) => matches(m, where)).length,
  create: async ({ data }: Args) => ({
    ...addRow(store.milestones, { goalId: null, description: null, ...data }, [
      ["userId", "slug"],
      ["goalId"],
    ]),
  }),
  deleteMany: async ({ where }: Args) => {
    const before = store.milestones.length;
    store.milestones = store.milestones.filter((m) => !matches(m, where));
    return { count: before - store.milestones.length };
  },
};

export const prisma = {
  goal,
  goalChecklistItem,
  milestone,
  /** A row taken by its id (db/member.ts), which is the first value every lock names. */
  $queryRaw: async (_sql: TemplateStringsArray, id: string) =>
    store.deletedAccounts.includes(id) ? [] : [{ id }],
  $transaction: async (run: (tx: unknown) => unknown) => run(prisma),
};
