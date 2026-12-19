/**
 * The website's milestones routes as docs/api-v1.md §7.12 describes them, for the tests of the
 * app's side: one member's milestones, each slug once, the presets named by slug, the text
 * cleaned as the server cleans it, and what can go wrong on the way.
 */
import { ApiError } from "@/api/errors";
import type { Milestone, MilestoneTier } from "@/milestones/model";

/**
 * The website's presets and their English titles (src/lib/data/milestone-presets.ts there), as of
 * 1.5: Holy Orders is recorded by its order, and the one "holy-orders" of 1.4 is still accepted
 * and named, but no longer offered (UNOFFERED_PRESETS there).
 */
export const WEBSITE_PRESETS: Record<"sacrament" | "spiritual", [slug: string, title: string][]> = {
  sacrament: [
    ["baptism", "Baptism"],
    ["confirmation", "Confirmation"],
    ["first-communion", "First Holy Communion"],
    ["reconciliation", "First Reconciliation"],
    ["anointing", "Anointing of the Sick"],
    ["holy-orders", "Holy Orders"],
    ["holy-orders-deacon", "Holy Orders (Deacon)"],
    ["holy-orders-priest", "Holy Orders (Priest)"],
    ["holy-orders-bishop", "Holy Orders (Bishop)"],
    ["matrimony", "Matrimony"],
  ],
  spiritual: [
    ["pilgrimage", "Pilgrimage"],
    ["consecration-mary", "Consecration to Our Lady"],
    ["retreat", "Spiritual Retreat"],
    ["rosary-daily", "Daily Rosary habit"],
    ["scripture-reading", "Completed Scripture reading"],
    ["divine-mercy", "Divine Mercy Novena"],
  ],
};

export const AGREEMENT_REQUIRED = new ApiError("forbidden", 403, { reason: "agreement_required" });
export const OFFLINE = new ApiError("offline", 0);
export const TOO_MANY = new ApiError("rate_limited", 429, { retryAfter: 60 });
export const BROKEN = new ApiError("server_error", 500);
/** A server from before 1.4 has no such route. */
export const OLDER = new ApiError("not_found", 404);
/** The presets the website offers no longer (still accepted, and named). */
export const UNOFFERED = ["holy-orders"];
/** Holy Orders by its order: a website from before 1.5 knows none of them (and refuses them, 400). */
export const ORDERS = ["holy-orders-deacon", "holy-orders-priest", "holy-orders-bishop"];

type Body = { tier?: unknown; slug?: unknown; title?: unknown; description?: unknown };

export class MilestonesServer {
  items: Milestone[] = [];
  /** Every request, in order ("POST /me/milestones"). */
  asked: string[] = [];
  /** Nothing is reached, or every answer is this. */
  down: ApiError | null = null;
  /** The current Terms & Conditions are accepted. */
  agreed = true;
  /** The next changes are not made: they are answered with these, in order. */
  refusals: ApiError[] = [];
  /** So many of the next changes are made, but their answers are lost on the way. */
  loseAnswers = 0;
  /** Waited for before an answer is given (a slow server). */
  wait: (method: string) => Promise<void> | void = () => undefined;
  /** A website from before 1.5: Holy Orders has no orders (they are refused as unknown presets). */
  before15 = false;
  private made = 0;

  /** One recorded already, the newest last. */
  add(tier: MilestoneTier, slug: string, title: string, more: Partial<Milestone> = {}): Milestone {
    this.made += 1;
    const milestone: Milestone = {
      id: `m${this.made}`,
      tier,
      slug,
      title,
      description: null,
      goalId: null,
      createdAt: new Date(Date.UTC(2026, 11, 1, 8, 0, this.made)).toISOString(),
      ...more,
    };
    this.items.push(milestone);
    return milestone;
  }

  /** What `getApiClient().send` is to the app. */
  send = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    this.asked.push(`${method} ${path.split("?")[0]}`);
    if (this.down) throw this.down;
    const refusal = method === "GET" ? undefined : this.refusals.shift();
    const answer = refusal ?? this.answer(method, path, body as Body);
    await this.wait(method);
    if (method !== "GET" && this.loseAnswers > 0) {
      this.loseAnswers -= 1;
      throw OFFLINE;
    }
    if (answer instanceof ApiError) throw answer;
    // As it arrives: a copy, through JSON.
    return answer === null ? null : JSON.parse(JSON.stringify(answer));
  };

  private answer(method: string, path: string, body: Body): unknown {
    const url = new URL(path, "https://example.org");
    const id = /^\/me\/milestones\/(.+)$/.exec(url.pathname)?.[1];
    if (method === "GET" && url.pathname === "/me/milestones") {
      const number = Number(url.searchParams.get("page") ?? 1);
      const size = Number(url.searchParams.get("pageSize") ?? 50);
      const order = ["sacrament", "spiritual", "personal"];
      const all = [...this.items].sort(
        (a, b) =>
          order.indexOf(a.tier) - order.indexOf(b.tier) ||
          b.createdAt.localeCompare(a.createdAt) ||
          b.id.localeCompare(a.id),
      );
      return {
        items: all.slice((number - 1) * size, number * size),
        page: {
          number,
          size,
          total: all.length,
          count: Math.max(1, Math.ceil(all.length / size)),
        },
      };
    }
    if (method === "POST" && url.pathname === "/me/milestones") {
      return this.agreed ? this.record(body) : AGREEMENT_REQUIRED;
    }
    if (method === "DELETE" && id) {
      this.items = this.items.filter((m) => m.id !== decodeURIComponent(id));
      return null;
    }
    return OLDER;
  }

  private record({ tier, slug, title, description }: Body): unknown {
    const refused = new ApiError("invalid_request", 400);
    if (typeof slug !== "string") return refused;
    const there = this.items.find((m) => m.slug === slug);
    if (tier === "sacrament" || tier === "spiritual") {
      const preset = WEBSITE_PRESETS[tier].find(([known]) => known === slug);
      if (!preset || (this.before15 && ORDERS.includes(slug))) return refused;
      return { milestone: there ?? this.add(tier, slug, preset[1]) };
    }
    const clean = (v: string) => v.replace(/\r\n?/g, "\n").replaceAll("\0", "").trim();
    if (tier !== "personal" || !/^personal-[0-9A-Za-z_-]{1,100}$/.test(slug)) return refused;
    if (typeof title !== "string" || !clean(title) || clean(title).length > 200) return refused;
    const about = description == null ? "" : clean(String(description));
    if (about.length > 4000) return refused;
    return {
      milestone: there ?? this.add("personal", slug, clean(title), { description: about || null }),
    };
  }
}

/** The current Terms & Conditions as the server sends them. */
const TERMS = {
  version: "2026-12-12",
  effectiveDate: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
  url: "https://etviafidei.com/agreement",
  screen: {
    title: "Via Fidei Agreement",
    lead: "Please read and accept.",
    keyPointsHeading: "The points that matter most",
    keyPoints: [],
    read: "Read the Via Fidei Agreement",
    agreementCheckbox: "I agree.",
    faithCheckbox: "I consent.",
    englishGoverns: "The English text governs.",
    englishShown: null,
    missing: "Check the boxes to continue.",
    submit: "Agree and continue",
    accepted: "Agreement accepted.",
  },
  sections: [],
  body: "# Via Fidei Agreement\n\nThe terms.",
};

/**
 * `@/api/index` for the whole app in these tests: the milestones are the server's, its Terms &
 * Conditions can be read and accepted, and nothing else is reached.
 */
export function apiOf(server: () => MilestonesServer) {
  const account = {
    agreement: async () => TERMS,
    agreementCheck: async () => ({ doc: TERMS, state: "live" }),
    acceptAgreement: async () => {
      server().agreed = true;
      return null;
    },
    me: async () => null,
    logout: async () => undefined,
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw OFFLINE;
      },
      store: async () => undefined,
      send: async (method: string, path: string, body?: unknown) => {
        if (!path.startsWith("/me/milestones")) throw OFFLINE;
        return server().send(method, path, body);
      },
    }),
    getAccountApi: () => account,
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
}
