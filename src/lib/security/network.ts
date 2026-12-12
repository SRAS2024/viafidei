/** The first four groups (the /64) of an IPv6 address, or null when it is not one. */
function ipv6Prefix64(ip: string): string | null {
  let host: string;
  try {
    // The URL parser checks the address and writes it one way (lower case, zeros run
    // together, an IPv4 tail as hex), so differently written forms of it agree.
    host = new URL(`http://[${ip}]/`).hostname;
  } catch {
    return null;
  }
  const inner = host.slice(1, -1);
  const split = inner.indexOf("::");
  const head = split === -1 ? inner : inner.slice(0, split);
  const tail = split === -1 ? "" : inner.slice(split + 2);
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const zeros = 8 - headGroups.length - tailGroups.length;
  if (split === -1 ? zeros !== 0 : zeros < 0) return null;
  const groups = [...headGroups, ...Array<string>(zeros).fill("0"), ...tailGroups];
  return groups.slice(0, 4).join(":");
}

/**
 * The connection something is counted against: the IPv4 address itself, or the /64 of an
 * IPv6 address (one home or phone holds a whole /64, so counting single IPv6 addresses
 * would give one attacker billions of allowances). Unknown addresses share one count.
 */
export function networkOf(ip: string | null | undefined): string {
  const value = (ip ?? "").trim();
  if (!value || value === "0.0.0.0" || value === "unknown") return "unknown";
  const v4 = value.replace(/^::ffff:/i, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4;
  const prefix = value.includes(":") ? ipv6Prefix64(value) : null;
  return prefix ? `${prefix}::/64` : value.toLowerCase().slice(0, 64);
}
