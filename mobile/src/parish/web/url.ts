/**
 * The parish web view reads addresses with this parser, never with the `URL` global: React
 * Native's `URL` is a few regular expressions (no lowercasing, no backslashes, no dot
 * segments), and the lock-down must read an address exactly as WebKit and Chromium do. So
 * this follows the WHATWG URL rules for http and https where they decide which site a load
 * belongs to:
 *
 * - leading and trailing spaces and control characters go; tabs and line breaks anywhere go;
 * - the scheme and the host are lowercased; `\` is a `/`; any run of slashes after the
 *   scheme is skipped ("https:example.org" and "https:\\\\example.org" are example.org);
 * - the host is what follows the LAST `@` of the authority ("https://good.org@evil.org" is
 *   evil.org), percent-decoded, without a trailing dot, in its ASCII (punycode) form;
 * - "." and ".." path segments (also written %2e) are resolved, so a path prefix check
 *   cannot be walked out of.
 *
 * Anything it cannot read with certainty is null (the caller then refuses the load).
 * Pure and tested (__tests__/parish-policy.test.ts).
 */

export type ParsedUrl = {
  /** The address as given, trimmed: what is opened outside the app. */
  href: string;
  /** "https:", lowercase. */
  protocol: string;
  /** Lowercase ASCII host without a trailing dot; "" for schemes without one (mailto:, …). */
  hostname: string;
  port: string;
  /** Always starts with "/" for http and https. */
  pathname: string;
  /** "?a=b" or "". */
  search: string;
  /** "#top" or "". */
  hash: string;
};

const SPECIAL = new Set(["http:", "https:"]);
const MAX_LENGTH = 8192;
// The WHATWG forbidden host code points (plus "%", which is decoded first).
const FORBIDDEN_HOST = /[\u0000- #%/:<>?@[\\\]^|\u007f]/;

/** Pure: the address read as the browser reads it, or null. */
export function parseUrl(input: unknown): ParsedUrl | null {
  if (typeof input !== "string") return null;
  const s = input.replace(/^[\u0000- ]+|[\u0000- ]+$/g, "").replace(/[\t\n\r]/g, "");
  if (!s || s.length > MAX_LENGTH) return null;
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);
  if (!scheme) return null;
  const protocol = `${scheme[1].toLowerCase()}:`;
  let rest = s.slice(scheme[0].length);
  if (!SPECIAL.has(protocol)) {
    const cut = rest.search(/[?#]/);
    const path = cut === -1 ? rest : rest.slice(0, cut);
    const tail = cut === -1 ? "" : rest.slice(cut);
    const hashAt = tail.indexOf("#");
    return {
      href: s,
      protocol,
      hostname: "",
      port: "",
      pathname: path,
      search: hashAt === -1 ? tail : tail.slice(0, hashAt),
      hash: hashAt === -1 ? "" : tail.slice(hashAt),
    };
  }
  rest = rest.replace(/^[/\\]+/, "");
  const end = rest.search(/[/\\?#]/);
  const authority = end === -1 ? rest : rest.slice(0, end);
  const after = end === -1 ? "" : rest.slice(end);
  const hostPort = authority.slice(authority.lastIndexOf("@") + 1);
  let rawHost: string;
  let port = "";
  if (hostPort.startsWith("[")) {
    const close = hostPort.indexOf("]");
    if (close === -1) return null;
    rawHost = hostPort.slice(0, close + 1).toLowerCase();
    const tail = hostPort.slice(close + 1);
    if (tail && !/^:\d*$/.test(tail)) return null;
    port = tail.slice(1);
  } else {
    const colon = hostPort.indexOf(":");
    rawHost = colon === -1 ? hostPort : hostPort.slice(0, colon);
    port = colon === -1 ? "" : hostPort.slice(colon + 1);
    if (!/^\d*$/.test(port)) return null;
    const host = asciiHost(rawHost);
    if (!host) return null;
    rawHost = host;
  }
  const q = after.search(/[?#]/);
  const rawPath = (q === -1 ? after : after.slice(0, q)).replace(/\\/g, "/");
  const tail = q === -1 ? "" : after.slice(q);
  const hashAt = tail.indexOf("#");
  return {
    href: s,
    protocol,
    hostname: rawHost,
    port: port === (protocol === "https:" ? "443" : "80") ? "" : port,
    pathname: resolveDots(rawPath),
    search: hashAt === -1 ? tail : tail.slice(0, hashAt),
    hash: hashAt === -1 ? "" : tail.slice(hashAt),
  };
}

/** Pure: an http(s) host lowercased, percent-decoded, in ASCII; null when it is not a host. */
export function asciiHost(raw: string): string | null {
  let host = raw;
  if (host.includes("%")) {
    try {
      host = decodeURIComponent(host);
    } catch {
      return null;
    }
  }
  host = nfc(host)
    .toLowerCase()
    .replace(/[\u3002\uff0e\uff61]/g, ".");
  if (host.endsWith(".")) host = host.slice(0, -1);
  if (!host || FORBIDDEN_HOST.test(host)) return null;
  const labels = host.split(".");
  if (labels.some((l) => !l)) return null;
  const ascii = labels.map((l) => (/^[\u0000-\u007f]*$/.test(l) ? l : `xn--${punycode(l)}`));
  return ascii.join(".");
}

function nfc(text: string): string {
  try {
    return text.normalize("NFC");
  } catch {
    return text;
  }
}

/** "/a/./b/../c" → "/a/c", as the browser resolves a path (also %2e and %2E). */
function resolveDots(path: string): string {
  if (!path) return "/";
  const parts = path.split("/").slice(1);
  const out: string[] = [];
  parts.forEach((p, i) => {
    const last = i === parts.length - 1;
    const seg = p.toLowerCase();
    if (seg === "." || seg === "%2e") {
      if (last) out.push("");
      return;
    }
    if (seg === ".." || seg === ".%2e" || seg === "%2e." || seg === "%2e%2e") {
      out.pop();
      if (last) out.push("");
      return;
    }
    out.push(p);
  });
  return `/${out.join("/")}`;
}

// RFC 3492 (Punycode), for a host written in its own script (a parish site at münchen.de).
const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;

function adapt(delta: number, points: number, first: boolean): number {
  let d = first ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / points);
  let k = 0;
  while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

function digit(d: number): string {
  return String.fromCharCode(d < 26 ? 97 + d : 22 + d);
}

/** Pure and tested: one label's Punycode ("münchen" → "mnchen-3ya"). */
export function punycode(label: string): string {
  const points = Array.from(label, (c) => c.codePointAt(0) ?? 0);
  let out = points
    .filter((c) => c < 0x80)
    .map((c) => String.fromCharCode(c))
    .join("");
  const basic = out.length;
  let handled = basic;
  if (basic) out += "-";
  let n = 128;
  let delta = 0;
  let bias = 72;
  while (handled < points.length) {
    let m = Number.MAX_SAFE_INTEGER;
    for (const c of points) if (c >= n && c < m) m = c;
    delta += (m - n) * (handled + 1);
    n = m;
    for (const c of points) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = BASE; ; k += BASE) {
          const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
          if (q < t) break;
          out += digit(t + ((q - t) % (BASE - t)));
          q = Math.floor((q - t) / (BASE - t));
        }
        out += digit(q);
        bias = adapt(delta, handled + 1, handled === basic);
        delta = 0;
        handled++;
      }
    }
    delta++;
    n++;
  }
  return out;
}

/** Pure: the host as people read it, without "www." ("www.holyname.org" → "holyname.org"). */
export function displayHost(hostname: string): string {
  return hostname.replace(/^www\./, "");
}
