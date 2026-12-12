/**
 * The mailbox an address is delivered to, as one person's variations of it collapse: lower
 * case, no +tag, no dots in a Gmail name. For counting only, so that maria+1@, maria+2@ …
 * are one person's: the giving guard (src/lib/give/risk.ts) and the emails a sign-up can send
 * (rate-limit.ts privateMailboxKeyPart). Mail always goes to the address as it was typed.
 */
export function mailboxOf(address: string): string {
  const lower = address.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at <= 0) return lower;
  let local = lower.slice(0, at).split("+")[0] ?? "";
  const domain = lower.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") local = local.replace(/\./g, "");
  return `${local}@${domain === "googlemail.com" ? "gmail.com" : domain}`;
}
