/**
 * Money is whole cents everywhere, and is written by placing the point between its digits: no
 * amount here is ever divided, so none is ever rounded.
 */

function digits(cents: number): { sign: string; whole: string; part: string } {
  if (!Number.isSafeInteger(cents)) throw new Error("An amount must be whole cents");
  const text = String(Math.abs(cents)).padStart(3, "0");
  return { sign: cents < 0 ? "-" : "", whole: text.slice(0, -2), part: text.slice(-2) };
}

/** "$1,234.56"; "-$5.00". */
export function usd(cents: number): string {
  const { sign, whole, part } = digits(cents);
  return `${sign}$${whole.replace(/\B(?=(\d{3})+$)/g, ",")}.${part}`;
}

/** "1234.56", for a file. */
export function usdPlain(cents: number): string {
  const { sign, whole, part } = digits(cents);
  return `${sign}${whole}.${part}`;
}

/** "1 gift", "2 gifts", "1,204 gifts". */
export function counted(count: number, one: string, many = `${one}s`): string {
  return `${new Intl.NumberFormat("en-US").format(count)} ${count === 1 ? one : many}`;
}
