/**
 * How the system's schedule becomes the plan (model.ts planSchedule) without any reminder missing
 * on the way: iOS may stop the app at any moment, and what is not in the schedule then does not
 * ring. Pure and tested (reminder-schedule.test.ts).
 */

/** A notice in the schedule, and what it is for: itself, or those that one for several names. */
export type Notice = { id: string; parts: readonly string[] };

export type Change =
  | { give: string }
  /** `after`: what takes its place. Should the system refuse one of those, this one stays. */
  | { takeOut: string; after: readonly string[] };

/** A part by its reminder and, where it is for one day only, that day ("r:<id>:<day>"). */
function partOf(part: string): { of: string; day: string | null } {
  const day = /:(\d{4}-\d{2}-\d{2})$/.exec(part)?.[1] ?? null;
  return { of: day ? part.slice(0, -day.length - 1) : part, day };
}

/**
 * The changes, one after another. What `differs` from what is `there` is given (the same id takes
 * the place of the one before). What is no longer in the `plan` goes after everything that is now
 * for the same reminder on the same day; before that only when the system's `max` is reached: then
 * the latest day goes whose place is taken already, or is no longer in the plan.
 */
export function changesTo(
  plan: readonly Notice[],
  there: readonly Notice[],
  differs: (id: string) => boolean,
  max: number,
): Change[] {
  const here = new Set(there.map((n) => n.id));
  const wanted = new Set(plan.map((n) => n.id));
  const give = plan.filter((n) => differs(n.id));
  const coming = new Map<string, { day: string | null; id: string }[]>();
  for (const { id, parts } of give) {
    for (const { of, day } of parts.map(partOf)) {
      const known = coming.get(of);
      if (known) known.push({ day, id });
      else coming.set(of, [{ day, id }]);
    }
  }
  const going = there
    .filter((n) => !wanted.has(n.id))
    .map(({ id, parts }) => {
      const own = parts.map(partOf);
      const after = own.flatMap(({ of, day }) =>
        (coming.get(of) ?? []).filter((c) => !c.day || !day || c.day === day).map((c) => c.id),
      );
      return { id, after: new Set(after), day: own[0]?.day ?? "" };
    })
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  const changes: Change[] = [];
  const given = new Set<string>();
  let count = there.length;
  const takeOut = (n: (typeof going)[number]) => {
    going.splice(going.indexOf(n), 1);
    changes.push({ takeOut: n.id, after: [...n.after].filter((id) => given.has(id)) });
    count--;
  };
  // First those that take the place of others, so that there is room for the rest.
  const replacing = new Set(going.flatMap((n) => [...n.after]));
  const order = [true, false].flatMap((r) => give.filter((n) => replacing.has(n.id) === r));
  for (const { id } of order) {
    if (!here.has(id)) {
      if (count >= max && going.length) {
        takeOut(going.find((n) => [...n.after].every((x) => given.has(x))) ?? going[0]!);
      }
      count++;
    }
    changes.push({ give: id });
    given.add(id);
  }
  for (const n of [...going]) takeOut(n);
  return changes;
}
