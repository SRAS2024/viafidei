/**
 * Whether a request's Accept-Encoding takes gzip: "gzip" or its old alias "x-gzip" is
 * listed with a q-value above 0, and neither is refused. Anything unclear (no header,
 * only "*", a malformed q-value, gzip refused under one name and taken under the other)
 * reads as no, and the plain body is sent: every client can read that.
 */
export function acceptsGzip(header: string | null | undefined): boolean {
  if (!header) return false;
  let taken = false;
  for (const part of header.split(",")) {
    const [coding = "", ...params] = part.split(";");
    const name = coding.trim().toLowerCase();
    if (name !== "gzip" && name !== "x-gzip") continue;
    let q = 1;
    for (const param of params) {
      const [key = "", value = ""] = param.split("=").map((s) => s.trim());
      if (key.toLowerCase() !== "q") continue;
      // RFC 9110 qvalue: 0 to 1, at most three decimals.
      q = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : 0;
    }
    if (q <= 0) return false;
    taken = true;
  }
  return taken;
}
