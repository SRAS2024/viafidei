import { useEffect, useState } from "react";

/**
 * What the page last read for this part of it: null when it could not be read at all. A
 * refresh that fails to read it changes nothing, so that neither the list on the screen nor
 * anything half typed beside it is taken away.
 */
export function useLastRead<T extends object>(read: T | null): T | null {
  const [last, setLast] = useState(read);
  if (read && read !== last) setLast(read);
  return read ?? last;
}

/** What has been deleted here from each list, by the list the server sent. */
const deletedFrom = new WeakMap<object, ReadonlySet<string>>();

/**
 * Which rows of `read` have been deleted here, and are not to be shown: until a refresh
 * brings a list without them, and when Back brings again the one that has them.
 */
export function useDeleted(read: object | null) {
  const [ids, setIds] = useState<ReadonlySet<string>>(
    () => (read && deletedFrom.get(read)) ?? new Set(),
  );
  useEffect(() => {
    if (read) deletedFrom.set(read, ids);
  }, [read, ids]);
  return {
    isDeleted: (id: string) => ids.has(id),
    markDeleted: (id: string) => setIds((current) => new Set(current).add(id)),
  };
}
