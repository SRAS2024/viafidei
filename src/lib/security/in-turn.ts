import { setImmediate } from "node:timers";

/**
 * At most a few of one caller's reads are worked on at a time; its others wait in line.
 *
 * The database answers ten questions at a time (src/lib/db/client.ts). A caller that asks for
 * hundreds of different things at once would hold all ten, and everybody else would stand behind
 * it until they were done. Kept to these, it leaves the rest of them free.
 */
export const AT_ONCE = 6;

interface Line {
  working: number;
  /**
   * One of them was started since the server last looked at what else has arrived. Many reads are
   * put together from what is in memory, without a pause: a hundred of them started one right
   * after the other would keep everybody waiting until the last was done. So a line starts one,
   * and the next after the server has looked around.
   */
  started: boolean;
  waiting: Array<() => void>;
}

const lines = new Map<string, Line>();

function begin(who: string, line: Line): void {
  line.working += 1;
  line.started = true;
  setImmediate(() => {
    line.started = false;
    callNext(who, line);
  });
}

function callNext(who: string, line: Line): void {
  if (line.started || line.working >= AT_ONCE) return;
  const next = line.waiting.shift();
  if (next) {
    begin(who, line);
    next();
  } else if (line.working === 0) {
    lines.delete(who);
  }
}

/** Runs `work` when it is the turn of one of `who`'s reads, first come, first served. */
export async function inTurn<T>(who: string, work: () => Promise<T>): Promise<T> {
  let line = lines.get(who);
  if (!line) {
    line = { working: 0, started: false, waiting: [] };
    lines.set(who, line);
  }
  const { waiting } = line;
  if (line.started || line.working >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else begin(who, line);
  try {
    return await work();
  } finally {
    line.working -= 1;
    callNext(who, line);
  }
}

/** How many callers have a read at work or waiting (tests). */
export function linesOpen(): number {
  return lines.size;
}
