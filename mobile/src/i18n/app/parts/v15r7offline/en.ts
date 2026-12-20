/**
 * Round 7, lane offline (1.5): a page never opened before, with the phone online and Via Fidei
 * silent, showed only "Loading" for 45 to 75 s (the client's own waits and tries, which stay as
 * they are) before "Via Fidei isn't answering right now…". After about 15 s of that the page says
 * once, politely, that Via Fidei is slow to answer and that the app is still trying
 * (src/offline/SlowAnswer.tsx). Never "offline": the phone is online. Spread after the base
 * dictionary and the earlier parts (../../en.ts). Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v15r7offlineen = {
  /** A page still waiting for Via Fidei's first answer after about 15 s, online. */
  "noAnswer.slow": "Via Fidei is slow to answer right now. The app is still trying.",
} as const;

export type V15R7OfflineDict = Record<keyof typeof v15r7offlineen, string>;
