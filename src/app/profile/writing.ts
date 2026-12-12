/**
 * Words written in a form, beside the version of them the account has by now. An entry or a
 * goal can be open here and on a phone at once, and what is saved last must not take the
 * place of newer words that its writer has never seen.
 *
 * Each field is looked at for itself. One that was not changed in the form follows the newer
 * version, one that was changed in one place only stands, and where both changed the same one
 * the writer is asked (NewerVersion.tsx). The apps go by the same rules.
 */

/** A form's fields. */
type Fields = Record<string, string>;

/** Whatever the account keeps has the time of its last change; a newer version has a later one. */
type Stored = { updatedAt: string };

/** How one kind of thing, an entry or a goal, is put into its form. */
export type Kind<F extends Fields, T extends Stored> = {
  fields: (thing: T) => F;
  /** The fields as they would be kept: what comes to the same is no change. */
  kept: (fields: F) => F;
};

/** What a form holds, and what each field held when the writing in it began. */
export type Writing<F extends Fields> = { mine: F; opened: F };

const pick = <F extends Fields>(from: F, names: (keyof F)[]) =>
  Object.fromEntries(names.map((name) => [name, from[name]])) as Partial<F>;

/** A form with nothing written in it yet. */
export function begin<F extends Fields, T extends Stored>(kind: Kind<F, T>, thing: T): Writing<F> {
  const fields = kind.fields(thing);
  return { mine: fields, opened: fields };
}

/** The fields that were changed in the form. */
export function changedIn<F extends Fields, T extends Stored>(
  { kept }: Kind<F, T>,
  { mine, opened }: Writing<F>,
): (keyof F)[] {
  const [now, before] = [kept(mine), kept(opened)];
  return Object.keys(now).filter((name) => now[name] !== before[name]);
}

/** The writing put onto what the account has: a field that was not changed follows that. */
export function onto<F extends Fields, T extends Stored>(
  kind: Kind<F, T>,
  { mine, opened }: Writing<F>,
  thing: T,
): Writing<F> {
  const changed = changedIn(kind, { mine, opened });
  const now = kind.fields(thing);
  return {
    mine: { ...now, ...pick(mine, changed) },
    opened: { ...now, ...pick(opened, changed) },
  };
}

/** What came of one request: how the thing stands now, or a newer version that was in its way. */
export type Sent<T, Failure> = { stored: T } | { newer: T } | { failure: Failure };

/** What came of a Save. `clash` is a version its writer has to see first. */
export type Saved<T, Failure> = { stored: T } | { clash: T } | { failure: Failure };

/** How often one Save is put onto yet a newer version. */
const TRIES = 4;

/**
 * Sends what was changed in a form, and only that, with the time of the version it was put
 * onto: the server turns it down when it has a newer one, and then it is put onto that.
 */
export async function saveChanges<
  F extends Fields,
  T extends Stored,
  Failure extends string,
>(options: {
  kind: Kind<F, T>;
  writing: Writing<F>;
  /** The newest version this page knows of. */
  known: T;
  /** What was sent from this form and never answered. Where that stands, nobody else wrote it. */
  unanswered: Partial<F>[];
  send: (changes: Partial<F>, baseUpdatedAt: string) => Promise<Sent<T, Failure>>;
}): Promise<Saved<T, Failure | "server_error">> {
  const { kind, writing, unanswered, send } = options;
  const [mine, opened] = [kind.kept(writing.mine), kind.kept(writing.opened)];
  let latest = options.known;
  for (let tries = 0; tries < TRIES; tries++) {
    const there = kind.kept(kind.fields(latest));
    const open = changedIn(kind, writing).filter((name) => mine[name] !== there[name]);
    const fromElsewhere = (name: keyof F) =>
      there[name] !== opened[name] && !unanswered.some((sent) => sent[name] === there[name]);
    if (open.some(fromElsewhere)) return { clash: latest };
    if (open.length === 0) return { stored: latest };
    const changes = pick(mine, open);
    const sent = await send(changes, latest.updatedAt);
    if ("newer" in sent) {
      latest = sent.newer;
      continue;
    }
    if ("failure" in sent && (sent.failure === "no_answer" || sent.failure === "server_error")) {
      unanswered.push(changes);
    }
    return sent;
  }
  return { failure: "server_error" };
}

/**
 * The newer version that a change was turned down for, out of the refusal's body
 * (changedElsewhere in src/lib/http/responses.ts); null when it was for another reason.
 */
export function newerVersion<T>(refusal: unknown, name: "entry" | "goal"): T | null {
  const { message, details } = (refusal ?? {}) as {
    message?: unknown;
    details?: Partial<Record<string, T>>;
  };
  return message === "changed_elsewhere" ? (details?.[name] ?? null) : null;
}
