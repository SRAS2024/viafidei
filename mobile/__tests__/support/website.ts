/**
 * The website as the app meets it (docs/api-v1.md §7), in memory: its members with what each
 * account has, and their logins. It takes one request at a time and looks at it in the order the
 * routes do: whose login it is, the Agreement, the limit, the body.
 */
import type { AgreementChange, ServerSavedReading, ServerSettings, User } from "@/api/account";
import { ApiError } from "@/api/errors";
import { GoalsServer } from "./goals-server";

export type Reply = { status: number; body?: unknown; headers?: Record<string, string> };
type Body = Record<string, unknown>;

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

export class Member {
  /** The versions of the Terms that they accepted, in order. */
  accepted: string[] = [];
  settings: ServerSettings = {
    ...{ language: "en", prayerLanguage: null, theme: "system", audioVoice: "female" },
    ...{ audioRate: 1, myParish: null, myParishWithdrawn: null, church: null, country: null },
  };
  /** Newest saved first. */
  favorites: { type: string; slug: string; savedAt: string }[] = [];
  readings: ServerSavedReading[] = [];
  days: string[] = [];
  /** Their goals, milestones and journals. */
  readonly words = new GoalsServer();
  /** Every request in their name, with what it said. */
  readonly heard: string[] = [];

  constructor(
    readonly id: string,
    readonly email: string,
    public password: string,
    public firstName: string,
    public lastName: string,
  ) {}

  hearts = () => this.favorites.map((f) => f.slug);
}

type Login = { of: Member; access: string; until: number; refresh: string; before: string | null };

/** The kinds of writes that are counted by the minute, and where they are. */
const COUNTED: [kind: "savedItem", path: RegExp][] = [
  ["savedItem", /^\/me\/(favorites|readings|prayer-days)/],
];

const refused = (status: number, reason?: string, more: object = {}): Reply => ({
  status,
  body: { error: { code: "refused", message: "", ...(reason ? { reason } : null), ...more } },
});
const ok = (body: unknown): Reply => ({ status: 200, body });
const done: Reply = { status: 204 };

export class Website {
  members: Member[] = [];
  /** The Terms, newest first. */
  terms: AgreementChange[] = [
    { version: "2026-12-06", effectiveDate: "2026-12-06", material: true, changeSummary: null },
  ];
  /**
   * `GET /agreement` carries every change, and /me the version that a member agreed to last, also
   * when it no longer counts (a server from before 1.4 does neither).
   */
  tellsChanges = true;
  /** A replaced refresh token is taken again while the pair that replaced it was never used. */
  takesReplaced = true;
  /** So many writes of a kind are taken in a minute. */
  limits: { savedItem: number } = { savedItem: Infinity };
  private logins: Login[] = [];
  private replaced = new Map<string, Login>();
  private counts = new Map<string, number>();
  private made = 0;
  private joined = 0;

  /** Somebody has an account. Their id says nothing of their name. */
  join(name: string, email = `${name.toLowerCase()}@example.com`): Member {
    const member = new Member(`u-${++this.joined}`, email, `${name}-password`, name, "Dawson");
    member.accepted = [this.terms[0]!.version];
    this.members.push(member);
    return member;
  }

  /** How many logins of `member` there are, in the apps and on the website. */
  loginsOf = (member: Member) => this.logins.filter((l) => l.of === member).length;
  /** Every login of `member` ends (they logged out of every device on another one). */
  endLogins(member: Member): void {
    this.logins = this.logins.filter((l) => l.of !== member);
  }
  /** The account goes, as at Delete account on the website. */
  remove(member: Member): void {
    this.endLogins(member);
    this.members = this.members.filter((m) => m !== member);
  }

  private tokens(login: Login) {
    login.access = `access-${++this.made}`;
    login.refresh = `refresh-${this.made}`;
    login.until = Date.now() + HOUR;
    return {
      accessToken: login.access,
      accessTokenExpiresAt: iso(login.until),
      refreshToken: login.refresh,
      refreshTokenExpiresAt: iso(Date.now() + 60 * 24 * HOUR),
    };
  }

  private logIn(of: Member) {
    const login: Login = { of, access: "", until: 0, refresh: "", before: null };
    this.logins.push(login);
    return this.tokens(login);
  }

  private renew(token: unknown): Reply {
    const login = this.logins.find((l) => l.refresh === token);
    const again = this.logins.find((l) => l.before !== null && l.before === token);
    if (login) {
      this.replaced.set(login.refresh, login);
      login.before = login.refresh;
      return ok({ tokens: this.tokens(login) });
    }
    if (again && this.takesReplaced) return ok({ tokens: this.tokens(again) });
    // A token that was replaced already is a copy: its login ends.
    const copied = this.replaced.get(String(token));
    this.logins = this.logins.filter((l) => l !== copied);
    return refused(401, "invalid_token");
  }

  private user(m: Member): User {
    return {
      ...{ id: m.id, email: m.email, firstName: m.firstName, lastName: m.lastName },
      ...{ emailVerified: true, language: m.settings.language ?? "en", createdAt: iso(0) },
      photoUrl: null,
    };
  }

  /** Where `m` stands: an acceptance counts until a version asks everybody again. */
  private standing(m: Member) {
    const now = this.terms[0]!;
    const asked = this.terms.find((t) => t.material)?.version ?? "";
    const last = [...m.accepted].sort().pop() ?? null;
    const counts = last !== null && last >= asked;
    return {
      ...{ required: !counts, version: now.version, sha256: `sha-${now.version}` },
      accepted: counts ? { version: last, at: iso(0) } : null,
      ...(this.tellsChanges ? { lastAccepted: last && { version: last, at: iso(0) } } : null),
    };
  }

  private agreement() {
    const [now] = this.terms;
    return {
      ...{ ...now!, sha256: `sha-${now!.version}`, locale: "en", requestedLocale: "en" },
      ...{ title: "Via Fidei Terms & Conditions", url: "https://etviafidei.com/agreement" },
      screen: { title: "Via Fidei Terms & Conditions", englishShown: null },
      sections: [{ id: "terms-of-use", number: 1, heading: "Part 1. Terms of Use" }],
      body: "# Via Fidei Terms & Conditions\n\n# Part 1. Terms of Use\n\nThe terms.",
      ...(this.tellsChanges ? { changes: this.terms } : null),
    };
  }

  /** The answer to one request; `token`: its bearer token. */
  async answer(method: string, url: string, sent: unknown, token: string | null): Promise<Reply> {
    const [path = "", query = ""] = url.split("?");
    const params = new URLSearchParams(query);
    const body = (sent ?? {}) as Body;
    const call = `${method} ${path}`;
    if (call === "GET /agreement") return ok(this.agreement());
    if (call === "POST /auth/refresh") return this.renew(body.refreshToken);
    if (call === "POST /auth/login") {
      const m = this.members.find((x) => x.email === body.email && x.password === body.password);
      if (!m) return refused(401, "invalid_credentials");
      return ok({ user: this.user(m), tokens: this.logIn(m), agreement: this.standing(m) });
    }
    if (call === "POST /auth/register") return this.register(body);
    const login = this.logins.find((l) => l.access === token && l.until > Date.now());
    if (!login) return refused(401, "invalid_token");
    // The pair is in use: the one it replaced is a copy from now on.
    login.before = null;
    const me = login.of;
    me.heard.push(`${method} ${url} ${JSON.stringify(sent) ?? ""}`);
    const held = this.standing(me).required;
    if (held && this.waitsForTerms(method, path, body)) return refused(403, "agreement_required");
    const kind = method === "GET" ? undefined : COUNTED.find(([, at]) => at.test(path))?.[0];
    if (kind && !this.takes(kind, me)) {
      const left = 60 - (Math.floor(Date.now() / 1000) % 60);
      return {
        ...refused(429, undefined, { retryAfter: left }),
        headers: { "retry-after": `${left}` },
      };
    }
    switch (call) {
      case "GET /me":
        return ok({ user: this.user(me), agreement: this.standing(me) });
      case "DELETE /me":
        if (body.currentPassword !== me.password) return refused(401, "wrong_password");
        this.remove(me);
        return done;
      case "POST /auth/logout":
        this.logins = this.logins.filter((l) => l !== login);
        return done;
      case "POST /auth/logout-all":
        this.endLogins(me);
        return done;
      case "POST /agreement/accept":
        if (body.sha256 !== `sha-${this.terms[0]!.version}`) return refused(409, "outdated");
        me.accepted.push(String(body.version));
        return ok({ agreement: this.standing(me) });
      case "GET /me/settings":
        return ok(me.settings);
      case "PATCH /me/settings":
        return ok(this.set(me, body));
      case "GET /me/prayer-days":
        return ok({ days: me.days });
      case "PATCH /me/prayer-days":
        return ok({ days: this.pray(me, body) });
      case "GET /me/favorites":
        return this.page(
          me.favorites.map(({ type, slug, savedAt }) => ({
            ...{ favoriteId: `f-${type}-${slug}`, savedAt },
            item: { id: `i-${type}-${slug}`, type, slug, title: slug },
          })),
          params,
        );
      case "GET /me/readings":
        return this.page(me.readings, params);
    }
    const [, , of, a = "", b = ""] = path.split("/").map(decodeURIComponent);
    if (of === "favorites") return this.favorite(method, me, a, b);
    if (of === "readings") return this.reading(method, me, a, params, body);
    if (of === "goals" || of === "journal" || of === "milestones") {
      return this.words(method, url, sent, me);
    }
    return refused(404);
  }

  /** What the Agreement holds: what is added or changed, never what is read or taken away. */
  private waitsForTerms(method: string, path: string, body: Body): boolean {
    if (!path.startsWith("/me/") || method === "GET" || method === "DELETE") return false;
    if (path === "/me/prayer-days") return Array.isArray(body.add) && body.add.length > 0;
    return true;
  }

  private takes(kind: "savedItem", m: Member): boolean {
    const key = `${kind} ${m.id} ${Math.floor(Date.now() / 60_000)}`;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return count <= this.limits[kind];
  }

  private register(body: Body): Reply {
    const email = String(body.email);
    if (this.members.some((m) => m.email === email)) return refused(409, "email_taken");
    const { version } = (body.agreement ?? {}) as { version?: string };
    const m = this.join(String(body.firstName), email);
    m.password = String(body.password);
    m.accepted = version ? [version] : [];
    m.settings.language = String(body.language);
    const answer = { user: this.user(m), agreement: this.standing(m), tokens: this.logIn(m) };
    return { status: 201, body: { ...answer, verificationEmailSent: true } };
  }

  private page(all: unknown[], params: URLSearchParams): Reply {
    const [number, size] = [Number(params.get("page") ?? 1), Number(params.get("pageSize") ?? 50)];
    if (size > 100) return refused(400);
    return ok({
      items: all.slice((number - 1) * size, number * size),
      page: { number, size, total: all.length, count: Math.max(1, Math.ceil(all.length / size)) },
    });
  }

  private set(m: Member, { myParish, myParishWithdrawn, ...rest }: Body): ServerSettings {
    const { id } = (myParish ?? {}) as { id?: string };
    m.settings = {
      ...m.settings,
      ...rest,
      ...(myParish === undefined
        ? null
        : {
            myParish: id
              ? ({ id, slug: id, title: id, designationLabel: "Parish", url: "" } as never)
              : null,
            myParishWithdrawn: null,
          }),
      ...(myParishWithdrawn === null ? { myParishWithdrawn } : null),
    };
    return m.settings;
  }

  private pray(m: Member, { clear, remove = [], add = [] }: Body): string[] {
    const days = new Set(clear ? [] : m.days);
    for (const d of remove as string[]) days.delete(d);
    for (const d of add as string[]) days.add(d);
    m.days = [...days].sort().reverse();
    return m.days;
  }

  private favorite(method: string, m: Member, type: string, slug: string): Reply {
    const there = m.favorites.find((f) => f.type === type && f.slug === slug);
    if (method === "PUT") {
      if (!there) m.favorites = [{ type, slug, savedAt: iso(Date.now()) }, ...m.favorites];
      return ok({});
    }
    m.favorites = m.favorites.filter((f) => f !== there);
    return done;
  }

  private reading(
    method: string,
    m: Member,
    date: string,
    params: URLSearchParams,
    body: Body,
  ): Reply {
    const [church, mass, variant] = ["church", "mass", "variant"].map((n) => params.get(n));
    const there = m.readings.find(
      (r) =>
        r.date === date &&
        r.church === church &&
        r.mass === mass &&
        r.variant === (variant ?? null),
    );
    if (method === "DELETE") {
      m.readings = m.readings.filter((r) => r !== there);
      return done;
    }
    const title = String(body.title ?? "");
    if (there) there.title = title;
    else {
      const savedId = `r-${++this.made}`;
      const saved = { savedId, savedAt: iso(Date.now()), date, church: church ?? "roman", title };
      m.readings = [{ ...saved, mass: mass ?? null, variant: variant ?? null }, ...m.readings];
    }
    return ok({});
  }

  private async words(method: string, url: string, sent: unknown, m: Member): Promise<Reply> {
    try {
      const answer = await m.words.send(method, url, sent ?? undefined);
      return answer === null ? done : ok(answer);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      return refused(e.status, e.reason);
    }
  }
}
