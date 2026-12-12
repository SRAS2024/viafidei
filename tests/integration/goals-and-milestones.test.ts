// Integration: goals and milestones against a real Postgres, through the apps' API with a
// real session and a real acceptance of the Agreement, and through the functions the
// website's pages share with it. Above all, requests that cross: a double press, an app
// asking again after a lost answer, a phone and a browser open at once. Each must be
// answered properly (never a 500), and what they leave must be what one would have left.
// Every crossing is tried many times over, since which request is first is up to the
// database. Runs under VITEST_INTEGRATION=1 on the isolated test database.

import { randomBytes } from "node:crypto";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAppSession } from "@/lib/auth/app-session";
import { JOURNAL_BODY_MAX } from "@/app/profile/journal/limits";
import { makeClientId } from "@/lib/content-shared/client-id";
import { addChecklistItem, completeGoal, createGoal, deleteGoal } from "@/lib/data/goals";
import { createJournalEntry, listJournalEntries } from "@/lib/data/journal";
import { deleteMilestone, listMilestones } from "@/lib/data/milestones";
import { listCompletedGoalsForUser, listGoalsForUser } from "@/lib/data/profile";
import { prisma } from "@/lib/db/client";
import { AccountGoneError } from "@/lib/db/member";
import { prepareAgreementAcceptance, recordAgreementAcceptance } from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { ask, type Answer } from "../helpers/goals-api";

const PREFIX = `int-goals-${randomBytes(3).toString("hex")}`;
const ROUNDS = 12;

type Member = { id: string; token: string };

/** A member with an iPhone signed in and the Agreement accepted on it. */
async function member(): Promise<Member> {
  const { id } = await prisma.user.create({
    data: {
      email: `${PREFIX}-${randomBytes(6).toString("hex")}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
  await recordAgreementAcceptance({
    userId: id,
    version: AGREEMENT_VERSION,
    sha256: englishAgreement().sha256,
    locale: "en",
    consents: { agreement: true, faith: true },
    method: "app-signup",
    platform: "ios",
  });
  const { tokens } = await createAppSession(id, { platform: "ios" });
  return { id, token: tokens.accessToken };
}

const erase = () => prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });

beforeAll(async () => {
  await erase();
  await prepareAgreementAcceptance();
});
afterAll(erase);

/** Each round has a member of its own, whose write limits are whole. */
async function rounds(run: (who: Member, round: number) => Promise<void>) {
  for (let round = 0; round < ROUNDS; round++) await run(await member(), round);
}

async function newGoal({ token }: Member, body: object = {}) {
  const made = await ask("POST", "goals", { token, body: { title: "Pray daily", ...body } });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return made.body.goal as { id: string; checklist: { id: string; label: string }[] };
}

/**
 * Ask for several things at once, in a certain order: the goal (or the journal entry) is held
 * until each request, in its turn, is seen waiting in the database for something another one
 * has. Chance seldom finds the moment between two requests' first lock and their second; this
 * always does.
 */
async function queuedOn<T>(
  id: string,
  requests: (() => Promise<T>)[],
  table: "Goal" | "JournalEntry" = "Goal",
): Promise<T[]> {
  const waiting = async () => {
    const [row] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    return row!.n;
  };
  const asked: Promise<T>[] = [];
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM ${Prisma.raw(`"${table}"`)} WHERE "id" = ${id} FOR UPDATE`;
    for (const request of requests) {
      const before = asked.length;
      const answer = request();
      // Looked at below, all together; until then a refusal is not an unhandled one.
      answer.catch(() => undefined);
      asked.push(answer);
      const asOf = Date.now();
      while ((await waiting()) <= before) {
        if (Date.now() - asOf > 2_000) throw new Error(`Request ${before} waits for nothing.`);
        await new Promise((next) => setTimeout(next, 2));
      }
    }
  });
  return Promise.all(asked);
}

/** What a change says when the account was deleted before its turn came. Nothing else may fail. */
function goneWithTheAccount(error: unknown) {
  if (error instanceof AccountGoneError) return { ok: false, reason: "account_gone" };
  throw error;
}

const times = <T>(n: number, make: () => Promise<T>) =>
  Promise.all(Array.from({ length: n }, make));
const statuses = (answers: Answer[]) => answers.map((a) => a.status).sort();
const steps = (goalId: string) =>
  prisma.goalChecklistItem.findMany({ where: { goalId }, orderBy: { sortOrder: "asc" } });

describe("the same request twice at the same moment", () => {
  it("makes one goal, with one set of steps, and every answer is that goal", async () => {
    await rounds(async ({ id: userId, token }) => {
      const id = makeClientId();
      const body = { id, title: "Pray daily", checklist: [{ label: "Kneel" }, { label: "Pray" }] };
      const answers = await times(4, () => ask("POST", "goals", { token, body }));
      expect(statuses(answers)).toEqual([200, 200, 200, 201]);
      for (const { body: answer } of answers) expect(answer).toEqual(answers[0]!.body);
      expect(await prisma.goal.count({ where: { userId } })).toBe(1);
      expect((await steps(id)).map((s) => s.label)).toEqual(["Kneel", "Pray"]);
    });
  });

  it("finishes a goal recorded as already completed once, with one milestone", async () => {
    await rounds(async ({ id: userId, token }) => {
      const body = { id: makeClientId(), title: "Walked to Santiago", completed: true };
      const answers = await times(4, () => ask("POST", "goals", { token, body }));
      expect(statuses(answers)).toEqual([200, 200, 200, 201]);
      for (const { body: answer } of answers) expect(answer).toEqual(answers[0]!.body);
      expect(answers[0]!.body.goal.status).toBe("completed");
      expect(await prisma.milestone.count({ where: { userId } })).toBe(1);
    });
  });

  it("gives one id to one member only", async () => {
    await rounds(async (one) => {
      const two = await member();
      const body = { id: makeClientId(), title: "Pray daily" };
      const answers = await Promise.all(
        [one, two].map(({ token }) => ask("POST", "goals", { token, body })),
      );
      expect(statuses(answers)).toEqual([201, 409]);
      expect(answers.find((a) => a.status === 409)!.body.error.reason).toBe("id_taken");
    });
  });

  it("finishes a goal once: one day, one milestone, the same in every answer", async () => {
    await rounds(async (who) => {
      const goal = await newGoal(who);
      const answers = await times(4, () =>
        ask("POST", `goals/${goal.id}/complete`, { token: who.token }),
      );
      expect(statuses(answers)).toEqual([200, 200, 200, 200]);
      for (const { body: answer } of answers) expect(answer).toEqual(answers[0]!.body);
      expect(answers[0]!.body.milestone.slug).toBe(`goal-${goal.id}`);
      expect(await prisma.milestone.count({ where: { userId: who.id } })).toBe(1);
    });
  });

  it("adds a step once when it is one step, and each in its own place when they are several", async () => {
    await rounds(async (who) => {
      const { token } = who;
      const goal = await newGoal(who, { checklist: [{ label: "first" }] });
      const path = `goals/${goal.id}/checklist`;
      const same = { id: makeClientId(), label: "Kneel" };
      const again = await times(4, () => ask("POST", path, { token, body: same }));
      expect(statuses(again)).toEqual([200, 200, 200, 201]);

      const several = await Promise.all(
        ["a", "b", "c", "d"].map((label) => ask("POST", path, { token, body: { label } })),
      );
      expect(statuses(several)).toEqual([201, 201, 201, 201]);
      const kept = await steps(goal.id);
      expect(kept.map((s) => s.sortOrder)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(kept.map((s) => s.label).sort()).toEqual(["Kneel", "a", "b", "c", "d", "first"]);
      // The last one in saw all the others.
      const fullest = Math.max(...several.map((a) => a.body.goal.checklist.length));
      expect(fullest).toBe(6);
    });
  });

  it("gives a step's id to one goal only", async () => {
    await rounds(async (who) => {
      const goals = [await newGoal(who), await newGoal(who)];
      const body = { id: makeClientId(), label: "Kneel" };
      const answers = await Promise.all(
        goals.map(({ id }) => ask("POST", `goals/${id}/checklist`, { token: who.token, body })),
      );
      expect(statuses(answers)).toEqual([201, 409]);
      expect(answers.find((a) => a.status === 409)!.body.error.reason).toBe("id_taken");
    });
  });

  it("records a milestone once, and removes one once", async () => {
    await rounds(async ({ id: userId, token }) => {
      const body = { tier: "sacrament", slug: "baptism" };
      const answers = await times(4, () => ask("POST", "milestones", { token, body }));
      expect(statuses(answers)).toEqual([200, 200, 200, 201]);
      for (const { body: answer } of answers) expect(answer).toEqual(answers[0]!.body);
      const path = `milestones/${answers[0]!.body.milestone.id}`;
      const gone = await times(4, () => ask("DELETE", path, { token }));
      expect(statuses(gone)).toEqual([204, 204, 204, 204]);
      expect(await prisma.milestone.count({ where: { userId } })).toBe(0);
    });
  });

  it("deletes a goal and a step once, and all the answers are 204", async () => {
    await rounds(async (who) => {
      const { token } = who;
      const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
      const step = `goals/${goal.id}/checklist/${goal.checklist[0]!.id}`;
      expect(statuses(await times(4, () => ask("DELETE", step, { token })))).toEqual([
        204, 204, 204, 204,
      ]);
      const path = `goals/${goal.id}`;
      expect(statuses(await times(4, () => ask("DELETE", path, { token })))).toEqual([
        204, 204, 204, 204,
      ]);
      expect(await prisma.goal.count({ where: { userId: who.id } })).toBe(0);
    });
  });

  it("saves a journal entry once", async () => {
    await rounds(async ({ id: userId, token }) => {
      const body = { id: makeClientId(), title: "Today", body: "Grace." };
      const answers = await times(4, () => ask("POST", "journal", { token, body }));
      expect(statuses(answers)).toEqual([200, 200, 200, 201]);
      for (const { body: answer } of answers) expect(answer).toEqual(answers[0]!.body);
      expect(await prisma.journalEntry.count({ where: { userId } })).toBe(1);
    });
  });
});

describe("requests that cross", () => {
  it("a goal is deleted while it is finished, changed, archived and given a step", async () => {
    await rounds(async (who) => {
      const { id: userId, token } = who;
      const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
      const at = `goals/${goal.id}`;
      const [done, ...others] = await Promise.all([
        ask("POST", `${at}/complete`, { token }),
        ask("DELETE", at, { token }),
        ask("PATCH", at, { token, body: { title: "New" } }),
        ask("POST", `${at}/archive`, { token }),
        ask("POST", `${at}/checklist`, { token, body: { label: "Pray" } }),
        ask("PATCH", `${at}/checklist/${goal.checklist[0]!.id}`, {
          token,
          body: { isCompleted: true },
        }),
      ]);
      expect([200, 404]).toContain(done!.status);
      const [deleted, ...changes] = others;
      expect(deleted!.status).toBe(204);
      // Done, or too late for a goal that was finished or had gone.
      for (const { status } of changes) expect([200, 201, 404, 409]).toContain(status);
      expect(await prisma.goal.count({ where: { userId } })).toBe(0);
      // Finished before it went, it left its milestone; otherwise there is none.
      const milestones = await prisma.milestone.findMany({ where: { userId } });
      expect(milestones).toHaveLength(done!.status === 200 ? 1 : 0);
      expect(milestones[0]?.goalId ?? null).toBeNull();
    });
  });

  it("a step is ticked while it is removed", async () => {
    await rounds(async (who) => {
      const { token } = who;
      const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
      const path = `goals/${goal.id}/checklist/${goal.checklist[0]!.id}`;
      const [ticked, removed] = await Promise.all([
        ask("PATCH", path, { token, body: { isCompleted: true } }),
        ask("DELETE", path, { token }),
      ]);
      expect([200, 404]).toContain(ticked.status);
      expect(removed.status).toBe(204);
      expect(await steps(goal.id)).toEqual([]);
    });
  });

  it("a step is ticked while its goal is finished: a tick said to be kept is in the record", async () => {
    await rounds(async (who) => {
      const { token } = who;
      const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
      const [ticked, done] = await Promise.all([
        ask("PATCH", `goals/${goal.id}/checklist/${goal.checklist[0]!.id}`, {
          token,
          body: { isCompleted: true },
        }),
        ask("POST", `goals/${goal.id}/complete`, { token }),
      ]);
      expect([200, 409]).toContain(ticked.status);
      expect(done.status).toBe(200);
      const [step] = await steps(goal.id);
      expect(step!.isCompleted).toBe(ticked.status === 200);
      expect(done.body.goal.checklist[0].isCompleted).toBe(ticked.status === 200);
    });
  });

  it("a goal is archived, restored and finished: it ends finished, with its day and milestone", async () => {
    await rounds(async (who) => {
      const { token } = who;
      const goal = await newGoal(who);
      const answers = await Promise.all(
        ["archive", "complete", "restore"].map((action) =>
          ask("POST", `goals/${goal.id}/${action}`, { token }),
        ),
      );
      expect(answers[1]!.status).toBe(200);
      for (const { status } of answers) expect([200, 409]).toContain(status);
      const kept = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
      expect(kept.status).toBe("COMPLETED");
      expect(kept.completedAt!.toISOString()).toBe(answers[1]!.body.goal.completedAt);
      expect(await prisma.milestone.count({ where: { goalId: goal.id } })).toBe(1);
    });
  });

  it("a goal is deleted while an entry is saved with it: the entry is kept, or was never made", async () => {
    await rounds(async (who) => {
      const { id: userId, token } = who;
      const goal = await newGoal(who);
      const [saved, deleted] = await Promise.all([
        ask("POST", "journal", { token, body: { title: "Today", body: "", goalId: goal.id } }),
        ask("DELETE", `goals/${goal.id}`, { token }),
      ]);
      expect([201, 404]).toContain(saved.status);
      expect(deleted.status).toBe(204);
      const entries = await prisma.journalEntry.findMany({ where: { userId } });
      expect(entries).toHaveLength(saved.status === 201 ? 1 : 0);
      expect(entries[0]?.goalId ?? null).toBeNull();
    });
  });

  it("an account is deleted while its goal is finished, changed and deleted", async () => {
    await rounds(async (who, round) => {
      const { id: userId } = who;
      const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
      const erased = () => prisma.user.delete({ where: { id: userId } });
      const work = [
        () => completeGoal(userId, goal.id),
        () => addChecklistItem(userId, goal.id, "Pray"),
        () => deleteGoal(userId, goal.id),
      ];
      // In every order: the deletion of the account first, second, third and last.
      const order: (() => Promise<unknown>)[] = [...work];
      order.splice(round % 4, 0, erased);
      const results = await queuedOn(
        goal.id,
        order.map((request) => () => request().catch(goneWithTheAccount)),
      );
      // Each change was done in time, or found nothing left to change. The account goes
      // whatever else is happening, and nothing of it is left.
      for (const result of results as { ok?: boolean; reason?: string }[]) {
        if (result.ok === false) {
          expect(["not_found", "completed", "account_gone"]).toContain(result.reason);
        }
      }
      const where = { where: { userId } };
      expect(await prisma.user.count({ where: { id: userId } })).toBe(0);
      expect(await prisma.goal.count(where)).toBe(0);
      expect(await prisma.milestone.count(where)).toBe(0);
    });
  });
});

describe("two changes made on the same version, at the same moment", () => {
  const KINDS = [
    { path: "goals", one: "goal", table: "Goal" },
    { path: "journal", one: "entry", table: "JournalEntry" },
  ] as const;

  it.each(KINDS)("$path: the first is kept, and the second is told of it", async (kind) => {
    const { path, one, table } = kind;
    await rounds(async ({ token }) => {
      const made = (await ask("POST", path, { token, body: { title: "T" } })).body[one];
      const change = (title: string) => () =>
        ask("PATCH", `${path}/${made.id}`, {
          token,
          body: { title, baseUpdatedAt: made.updatedAt },
        });
      const [phone, tablet] = await queuedOn(made.id, [change("Phone"), change("Tablet")], table);
      expect([phone!.status, phone!.body[one].title]).toEqual([200, "Phone"]);
      expect(tablet!.status).toBe(409);
      expect(tablet!.body.error).toMatchObject({
        code: "conflict",
        reason: "changed_elsewhere",
        [one]: phone!.body[one],
      });
      expect((await ask("GET", `${path}/${made.id}`, { token })).body).toEqual(phone!.body);
    });
  });

  it.each(KINDS)("$path: the same words twice are one version, saved", async (kind) => {
    const { path, one, table } = kind;
    await rounds(async ({ token }) => {
      const made = (await ask("POST", path, { token, body: { title: "T" } })).body[one];
      const again = () =>
        ask("PATCH", `${path}/${made.id}`, {
          token,
          body: { title: "New", baseUpdatedAt: made.updatedAt },
        });
      const [first, second] = await queuedOn(made.id, [again, again], table);
      expect([first!.status, second!.status]).toEqual([200, 200]);
      expect(first!.body[one].title).toBe("New");
      expect(second!.body).toEqual(first!.body);
    });
  });
});

describe("what is left, and in what order", () => {
  it("keeps a goal's milestone and its journal entries when the goal is deleted", async () => {
    const who = await member();
    const { token } = who;
    const goal = await newGoal(who, { dueDate: "2026-12-25", description: "D" });
    const entry = await ask("POST", "journal", {
      token,
      body: { title: "On the way", body: "Grace.", goalId: goal.id },
    });
    expect(entry.body.entry.goalId).toBe(goal.id);
    const of = `journal?goalId=${goal.id}`;
    expect((await ask("GET", of, { token })).body.items).toEqual([entry.body.entry]);

    const done = await ask("POST", `goals/${goal.id}/complete`, { token });
    // The website's completed page shows the same goal, with its steps and its journal.
    const [record] = await listCompletedGoalsForUser(who.id);
    expect(record).toMatchObject({
      id: goal.id,
      journal: { total: 1, nextSkip: null, entries: [{ title: "On the way" }] },
    });
    expect(record!.dueDate).toEqual(new Date("2026-12-25T00:00:00.000Z"));

    expect((await ask("DELETE", `goals/${goal.id}`, { token })).status).toBe(204);
    expect((await ask("GET", "milestones", { token })).body.items).toEqual([
      { ...done.body.milestone, goalId: null },
    ]);
    const { items } = (await ask("GET", "journal", { token })).body;
    expect(items).toEqual([{ ...entry.body.entry, goalId: null }]);
    expect((await ask("GET", of, { token })).body.items).toEqual([]);
  });

  it("puts no more on the page of finished goals than one answer holds, and says where the rest is", async () => {
    const who = await member();
    const body = "기도".repeat(JOURNAL_BODY_MAX / 2);
    const goals = [];
    for (const title of ["First", "Second"]) {
      const goal = await newGoal(who, { title });
      for (let n = 1; n <= 3; n++) {
        await createJournalEntry({ userId: who.id, goalId: goal.id, title: `${title} ${n}`, body });
      }
      expect((await ask("POST", `goals/${goal.id}/complete`, { token: who.token })).status).toBe(
        200,
      );
      goals.push(goal);
    }
    // Somebody else's entry is on nobody's page but their own, whatever goal it names.
    const other = await member();
    await prisma.journalEntry.create({
      data: { userId: other.id, goalId: goals[1]!.id, title: "Not hers", body: "Words" },
    });

    const shown = await listCompletedGoalsForUser(who.id);
    const titles = (entries: { title: string }[]) => entries.map((entry) => entry.title);
    // Three entries of 300 KB are the most that fit in an answer of 1 MB.
    expect(
      shown.map(({ journal }) => [journal.total, journal.nextSkip, titles(journal.entries)]),
    ).toEqual([
      [3, null, ["Second 3", "Second 2", "Second 1"]],
      [3, 0, []],
    ]);
    expect(shown[0]!.journal.entries[0]!.body).toBe(body);
    const rest = await listJournalEntries(who.id, {
      goalId: shown[1]!.id,
      sort: "newest",
      skip: shown[1]!.journal.nextSkip!,
    });
    expect(titles(rest.entries)).toEqual(["First 3", "First 2", "First 1"]);
    expect(rest.nextSkip).toBeNull();
  });

  it("never brings back a milestone the member removed, on either surface", async () => {
    const who = await member();
    const goal = await newGoal(who);
    const done = await completeGoal(who.id, goal.id);
    if (!done.ok || !done.milestone) throw new Error("not finished");
    expect(await deleteMilestone(who.id, done.milestone.id)).toEqual({ ok: true });
    expect(await completeGoal(who.id, goal.id)).toMatchObject({ ok: true, milestone: null });
    const again = await ask("POST", `goals/${goal.id}/complete`, { token: who.token });
    expect(again.body).toMatchObject({
      goal: { completedAt: done.goal.completedAt!.toISOString() },
      milestone: null,
    });
    expect(await prisma.milestone.count({ where: { userId: who.id } })).toBe(0);
  });

  it("answers for an id the database refuses as for one that is nobody's", async () => {
    const who = await member();
    const { token } = who;
    const goal = await newGoal(who, { checklist: [{ label: "Kneel" }] });
    const made = await ask("POST", "journal", { token, body: { title: "T" } });
    expect(made.status).toBe(201);
    for (const id of ["%00", "a%00b", "nothing"]) {
      for (const [method, path, body] of [
        ["GET", `goals/${id}`],
        ["PATCH", `goals/${id}`, { title: "New" }],
        ["POST", `goals/${id}/complete`],
        ["POST", `goals/${id}/archive`],
        ["POST", `goals/${id}/restore`],
        ["POST", `goals/${id}/checklist`, { label: "Pray" }],
        ["PATCH", `goals/${goal.id}/checklist/${id}`, { isCompleted: true }],
        ["GET", `journal/${id}`],
        ["PATCH", `journal/${id}`, { title: "New" }],
        ["POST", "journal", { title: "New", goalId: decodeURIComponent(id) }],
      ] as [string, string, object?][]) {
        const res = await ask(method, path, { token, body });
        expect([res.status, res.body.error.code], `${method} ${path}`).toEqual([404, "not_found"]);
      }
      for (const path of [
        `goals/${id}`,
        `goals/${goal.id}/checklist/${id}`,
        `milestones/${id}`,
        `journal/${id}`,
      ]) {
        expect((await ask("DELETE", path, { token })).status, `DELETE ${path}`).toBe(204);
      }
      // The lists of one goal's entries, and an entry the website's form sends with a goal.
      expect((await ask("GET", `journal?goalId=${id}`, { token })).body.items).toEqual([]);
      const goalId = decodeURIComponent(id);
      expect(await listJournalEntries(who.id, { goalId })).toEqual({ entries: [], nextSkip: null });
      const entry = await createJournalEntry({ userId: who.id, title: "T", body: "", goalId });
      expect(entry.goalId).toBeNull();
      await prisma.journalEntry.delete({ where: { id: entry.id } });
    }
    expect((await ask("GET", `goals/${goal.id}`, { token })).body.goal).toEqual(goal);
    expect((await ask("GET", "journal", { token })).body.items).toEqual([made.body.entry]);
  });

  it("lists goals and milestones the same way to the apps as to the website's pages", async () => {
    const who = await member();
    const { id: userId, token } = who;
    const made = [];
    for (const title of ["1", "2", "3", "4", "5", "6"]) {
      const goal = await createGoal({ userId, title });
      if (!goal.ok) throw new Error(goal.reason);
      made.push(goal.goal.id);
    }
    // Two changed at the very same moment, and two finished goals, one without its date.
    const at = new Date("2026-06-01T00:00:00Z");
    await prisma.goal.updateMany({
      where: { id: { in: made.slice(0, 2) } },
      data: { updatedAt: at },
    });
    await prisma.goal.updateMany({
      where: { id: { in: made.slice(2, 5) } },
      data: { status: "COMPLETED", completedAt: at },
    });
    await prisma.goal.update({ where: { id: made[3]! }, data: { completedAt: null } });

    const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
    const paged = async (path: string, pages: number) => {
      const rows: { id: string }[] = [];
      for (let n = 1; n <= pages; n++) {
        const res = await ask("GET", `${path}page=${n}&pageSize=1`, { token });
        rows.push(...res.body.items);
      }
      return ids(rows);
    };
    // One at a time, every goal comes once, in the order the website shows them.
    const current = ids(await listGoalsForUser(userId));
    expect(current[0]).toBe(made[5]);
    expect(await paged("goals?", 3)).toEqual(current);
    const completed = ids(await listCompletedGoalsForUser(userId));
    expect(completed.at(-1)).toBe(made[3]);
    expect(await paged("goals?list=completed&", 3)).toEqual(completed);

    for (const body of [
      { tier: "personal", slug: "personal-a", title: "Personal" },
      { tier: "spiritual", slug: "retreat" },
      { tier: "sacrament", slug: "baptism" },
      { tier: "sacrament", slug: "matrimony" },
    ]) {
      expect((await ask("POST", "milestones", { token, body })).status).toBe(201);
    }
    const milestones = await listMilestones(userId);
    expect(milestones.map((m) => m.slug)).toEqual([
      "matrimony",
      "baptism",
      "retreat",
      "personal-a",
    ]);
    expect(await paged("milestones?", 4)).toEqual(ids(milestones));
  });
});
