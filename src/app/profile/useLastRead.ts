import { useState } from "react";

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
