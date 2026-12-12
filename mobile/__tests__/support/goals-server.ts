/**
 * A small server that answers as docs/api-v1.md says (§1.8, §7.8, §7.11, §7.12), for the tests
 * of the Goals pages: the goals, their steps and milestones, and the journal. It keeps the
 * member's rows, refuses what the real one refuses, in its order (the Agreement, the limit, the
 * body, the goal), and answers a create that is sent again with the row as it stands.
 */
import { ApiError } from "@/api/errors";
import type { Goal } from "@/goals/model";
import type { JournalEntry } from "@/journal/model";

type Body = Record<string, unknown>;
type Row = Goal & {
  /** When the goal's own words, date or status last changed: the order of the current list. */
  moved: number;
};
export type Milestone = { id: string; slug: string; title: string; goalId: string | null };

/** The ids the real one takes from an app (the website's CLIENT_ID). */
export const APP_ID = /^[a-z][a-z0-9]{19,39}$/;
const clean = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n");

const refused = (status: number, reason?: string, retryAfter?: number) => {
  const code = {
    400: "invalid_request",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    429: "rate_limited",
    500: "server_error",
  }[status] as ConstructorParameters<typeof ApiError>[0];
  return new ApiError(code, status, { reason, retryAfter });
};
export const OFFLINE = new ApiError("offline", 0);
export const TOO_MANY = new ApiError("rate_limited", 429);

export class GoalsServer {
  rows: Row[] = [];
  milestones: Milestone[] = [];
  entries: JournalEntry[] = [];
  /** Ids that are another member's rows. */
  taken = new Set<string>();
  /** Each request as it came: "POST /me/goals". */
  log: string[] = [];
  /** The bodies of the writes, in order. */
  bodies: { at: string; body: Body }[] = [];
  /** Thrown before anything is looked at (no internet, a server error). */
  down: ApiError | null = null;
  /** The Agreement waits: every POST and PATCH is held. */
  held = false;
  /** The limit is reached: every write is refused. */
  limited = false;
  /** So many more writes are taken before the limit is reached. */
  takes = Infinity;
  /** The seconds a refusal for the limit says to wait. */
  wait: number | undefined = 20;
  /** A server from before the goals: it gives a new entry of the journal an id of its own. */
  older = false;
  /** It looks at `baseUpdatedAt`; one that does not know it yet takes every change. */
  versions = true;
  /** The longest an entry of the journal may be (20,000 characters with an older server). */
  longest = 100_000;
  /** So many of the next writes are done, and their answers never arrive. */
  lose = 0;
  /** Each request waits for this before it is answered. */
  gate: Promise<void> | null = null;
  private clock = Date.parse("2026-12-01T08:00:00.000Z");

  private now(): string {
    this.clock += 60_000;
    return new Date(this.clock).toISOString();
  }
  private count = 0;
  private id(prefix: string): string {
    return `${prefix}${String((this.count += 1)).padStart(22, "0")}`;
  }

  /** Puts a goal there, as the website would have made it. */
  add(goal: Partial<Goal> & { id: string; title: string }): Row {
    const at = this.now();
    const row: Row = {
      description: null,
      status: "active",
      dueDate: null,
      completedAt: goal.status === "completed" ? at : null,
      checklist: [],
      createdAt: at,
      updatedAt: at,
      ...goal,
      moved: this.clock,
    };
    this.rows.push(row);
    return row;
  }
  write(entry: Partial<JournalEntry> & { id: string; title: string }): JournalEntry {
    const at = this.now();
    const made = {
      body: "",
      date: at.slice(0, 10),
      createdAt: at,
      updatedAt: at,
      isFavorite: false,
      goalId: null,
      ...entry,
    };
    this.entries.push(made);
    return made;
  }
  goal(id: string): Row | undefined {
    return this.rows.find((g) => g.id === id);
  }
  /** Finishes a goal at once, as the website would. */
  finish(id: string): void {
    this.complete(this.goal(id)!);
  }
  /** Other words for a goal, saved on the website. */
  reword(id: string, words: Partial<Pick<Goal, "title" | "description" | "dueDate">>): void {
    const row = this.goal(id)!;
    Object.assign(row, words);
    this.touch(row);
  }
  /** Something of an entry changes on the website; its time may stay, as it does for a heart. */
  revise(id: string, changes: Partial<JournalEntry>): void {
    const entry = this.entries.find((e) => e.id === id)!;
    Object.assign(entry, { updatedAt: this.now() }, changes);
  }
  /** The words of the writes of one kind, in order ("PATCH", "/me/goals/g1"). */
  sent(method: string, path: string): Body[] {
    return this.bodies.filter((b) => b.at === `${method} ${path}`).map((b) => b.body);
  }
  /** The requests of one kind ("POST", "/complete"). */
  asked(method: string, end = ""): string[] {
    return this.log.filter((l) => l.startsWith(`${method} `) && l.split("?")[0]!.endsWith(end));
  }

  /** The app's `send` (src/api/client.ts). */
  send = async (method: string, url: string, body?: unknown): Promise<unknown> => {
    this.log.push(`${method} ${url}`);
    if (body !== undefined) this.bodies.push({ at: `${method} ${url}`, body: body as Body });
    await this.gate;
    if (this.down) throw this.down;
    const [path = "", query = ""] = url.split("?");
    const parts = path.split("/").filter(Boolean);
    const write = method !== "GET";
    if (parts[0] !== "me") throw refused(404);
    if (this.older && parts[1] !== "journal") throw refused(404);
    if (this.held && (method === "POST" || method === "PATCH")) {
      throw refused(403, "agreement_required");
    }
    if (write && (this.limited || (this.takes -= 1) < 0)) throw refused(429, undefined, this.wait);
    const sent = (body ?? {}) as Body;
    const params = new URLSearchParams(query);
    const answer =
      parts[1] === "goals"
        ? this.goals(method, parts.slice(2), params, sent)
        : parts[1] === "journal"
          ? this.journal(method, parts[2], params, sent)
          : this.milestone(method, parts[2]);
    if (write && this.lose > 0) {
      this.lose -= 1;
      throw OFFLINE;
    }
    // What is answered is a copy: the app never holds the server's own rows.
    return answer === null ? null : JSON.parse(JSON.stringify(answer));
  };

  private page<T>(all: T[], params: URLSearchParams) {
    const number = Number(params.get("page") ?? 1);
    const size = Number(params.get("pageSize") ?? 50);
    if (size > 100) throw refused(400);
    return {
      items: all.slice((number - 1) * size, number * size),
      page: { number, size, total: all.length, count: Math.max(1, Math.ceil(all.length / size)) },
    };
  }

  private shown({ moved: _moved, ...goal }: Row): Goal {
    return goal;
  }
  private withMilestone(row: Row) {
    const milestone = this.milestones.find((m) => m.slug === `goal-${row.id}`) ?? null;
    return { goal: this.shown(row), milestone };
  }
  private complete(row: Row) {
    if (row.status === "completed") return;
    row.status = "completed";
    row.completedAt = this.touch(row);
    this.milestones.push({
      id: this.id("m"),
      slug: `goal-${row.id}`,
      title: row.title,
      goalId: row.id,
    });
  }
  /** The goal itself changed: it goes first in its list. */
  private touch(row: Row): string {
    row.updatedAt = this.now();
    row.moved = this.clock;
    return row.updatedAt;
  }

  private goals(method: string, parts: string[], params: URLSearchParams, sent: Body) {
    const [id, what, stepId] = parts;
    if (!id) {
      if (method === "POST") return this.create(sent);
      const done = params.get("list") === "completed";
      const list = this.rows
        .filter((g) => (g.status === "completed") === done)
        .sort((a, b) => (done ? b.completedAt!.localeCompare(a.completedAt!) : b.moved - a.moved));
      return { ...this.page(list.map(this.shown), params), counts: {} };
    }
    const row = this.goal(id);
    if (method === "DELETE" && !what) {
      this.rows = this.rows.filter((g) => g.id !== id);
      for (const e of this.entries) if (e.goalId === id) e.goalId = null;
      for (const m of this.milestones) if (m.goalId === id) m.goalId = null;
      return null;
    }
    if (method === "DELETE") {
      if (row) {
        row.checklist = row.checklist.filter((s) => s.id !== stepId);
        row.updatedAt = this.now();
      }
      return null;
    }
    if (!row) throw refused(404);
    if (method === "GET") return { goal: this.shown(row) };
    if (what === "complete") {
      this.complete(row);
      return this.withMilestone(row);
    }
    const { baseUpdatedAt: base, ...words } = sent;
    const onBase = !what && this.versions && base !== undefined;
    if (onBase && this.isAlready(row, words)) return { goal: this.shown(row) };
    if (row.status === "completed") throw refused(409, "completed");
    // A step that was ticked is no newer version of the goal's own words.
    if (onBase && row.moved > Date.parse(String(base))) throw refused(409, "changed_elsewhere");
    if (what === "archive" || what === "restore") {
      const next = what === "archive" ? "archived" : "active";
      if (row.status !== next) {
        row.status = next;
        this.touch(row);
      }
      return { goal: this.shown(row) };
    }
    if (what === "checklist") return this.step(method, row, stepId, sent);
    this.change(row, words);
    this.touch(row);
    return { goal: this.shown(row) };
  }

  /** A change that says what is there already is none. */
  private isAlready(row: object, words: Body): boolean {
    const there = row as Body;
    const said = (v: unknown) => (typeof v === "string" ? clean(v).trim() : v) || null;
    return Object.entries(words).every(([k, v]) => said(v) === said(there[k]));
  }

  private create(sent: Body) {
    const id = sent.id === undefined ? this.id("g") : String(sent.id);
    if (!APP_ID.test(id)) throw refused(400);
    if (this.taken.has(id)) throw refused(409, "id_taken");
    let row = this.goal(id);
    if (!row) {
      if (!clean(sent.title).trim()) throw refused(400);
      row = this.add({ id, title: "-" });
      this.change(row, sent);
    }
    if (sent.completed === true) this.complete(row);
    return this.withMilestone(row);
  }

  private change(row: Row, sent: Body) {
    const title = clean(sent.title).trim();
    const description = clean(sent.description).trim();
    const day = sent.dueDate;
    if (Object.keys(sent).every((k) => !["title", "description", "dueDate"].includes(k))) {
      throw refused(400);
    }
    if ("title" in sent && (!title || title.length > 200)) throw refused(400);
    if (description.length > 4000) throw refused(400);
    if (day != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(day))) throw refused(400);
    if ("title" in sent) row.title = title;
    if ("description" in sent) row.description = description || null;
    if ("dueDate" in sent) row.dueDate = day == null ? null : String(day);
  }

  private step(method: string, row: Row, stepId: string | undefined, sent: Body) {
    const label = clean(sent.label).trim();
    if ("label" in sent && (!label || label.length > 200)) throw refused(400);
    if (method === "POST") {
      const id = sent.id === undefined ? this.id("s") : String(sent.id);
      if (!APP_ID.test(id)) throw refused(400);
      if (this.taken.has(id)) throw refused(409, "id_taken");
      if (!row.checklist.some((s) => s.id === id)) {
        row.checklist.push({ id, label, isCompleted: false });
      }
      row.updatedAt = this.now();
      return { item: row.checklist.find((s) => s.id === id), goal: this.shown(row) };
    }
    const item = row.checklist.find((s) => s.id === stepId);
    if (!item) throw refused(404);
    if ("label" in sent) item.label = label;
    if ("isCompleted" in sent) item.isCompleted = sent.isCompleted === true;
    row.updatedAt = this.now();
    return { item, goal: this.shown(row) };
  }

  private milestone(method: string, id: string | undefined) {
    if (method !== "DELETE") throw refused(404);
    this.milestones = this.milestones.filter((m) => m.id !== id);
    return null;
  }

  private journal(method: string, id: string | undefined, params: URLSearchParams, sent: Body) {
    if (!id && method === "GET") {
      const goalId = params.get("goalId");
      const of = this.entries.filter((e) => !goalId || e.goalId === goalId);
      return this.page(
        [...of].sort((a, b) => b.date.localeCompare(a.date)),
        params,
      );
    }
    if (method === "POST") {
      const made = this.older || sent.id === undefined ? this.id("j") : String(sent.id);
      if (!APP_ID.test(made)) throw refused(400);
      if (this.taken.has(made)) throw refused(409, "id_taken");
      const there = this.entries.find((e) => e.id === made);
      if (there) return { entry: there };
      if (sent.goalId && !this.goal(String(sent.goalId))) throw refused(404);
      this.measure(sent);
      if (!clean(sent.title).trim()) throw refused(400);
      return { entry: this.write({ ...(sent as Partial<JournalEntry>), id: made } as never) };
    }
    const entry = this.entries.find((e) => e.id === id);
    if (method === "DELETE") {
      this.entries = this.entries.filter((e) => e.id !== id);
      return null;
    }
    if (!entry) throw refused(404);
    if (method === "GET") return { entry };
    this.measure(sent);
    const { baseUpdatedAt: base, ...words } = sent;
    if (this.versions && base !== undefined) {
      if (this.isAlready(entry, words)) return { entry };
      if (entry.updatedAt > String(base)) throw refused(409, "changed_elsewhere");
    }
    Object.assign(entry, words, { updatedAt: this.now() });
    return { entry };
  }

  /** The longest an entry may be. */
  private measure({ title, body }: Body): void {
    if (clean(title).trim().length > 200 || clean(body).length > this.longest) throw refused(400);
  }
}
