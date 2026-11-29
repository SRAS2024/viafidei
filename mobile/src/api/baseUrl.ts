/**
 * Where the app finds the API (docs/api-v1.md).
 *
 * Release builds talk only to https://etviafidei.com/api/v1. A development build uses, in
 * order: the in-app override, EXPO_PUBLIC_VF_API_BASE, production once it answers 200 on
 * /catalog, else a website running on this Mac. Plain http is accepted only for this Mac's
 * own addresses, and only in a development build.
 */
export const PRODUCTION_API = "https://etviafidei.com/api/v1";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

export function devFallbackBase(os: string): string {
  // The Android emulator reaches the Mac at 10.0.2.2.
  return os === "android" ? "http://10.0.2.2:3000/api/v1" : "http://localhost:3000/api/v1";
}

export function isAllowedBase(url: string | null | undefined, isDev: boolean): url is string {
  if (!url) return false;
  const m = url.match(/^(https?):\/\/([^/:?#]+)(:\d+)?(\/[^?#]*)?$/i);
  if (!m) return false;
  const [, scheme, host] = m;
  if (scheme.toLowerCase() === "https") return isDev || url.startsWith(PRODUCTION_API);
  return isDev && LOCAL_HOSTS.has(host.toLowerCase());
}

export type ResolveOptions = {
  isDev: boolean;
  os: string;
  override?: string | null;
  envBase?: string | null;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
};

export async function resolveApiBase(opts: ResolveOptions): Promise<string> {
  if (!opts.isDev) return PRODUCTION_API;
  for (const candidate of [opts.override, opts.envBase]) {
    if (isAllowedBase(candidate, true)) return candidate.replace(/\/+$/, "");
  }
  const doFetch = opts.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000);
  try {
    const res = await doFetch(`${PRODUCTION_API}/catalog`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (res.status === 200) return PRODUCTION_API;
  } catch {
    // Offline or blocked: fall through to the local website.
  } finally {
    clearTimeout(timer);
  }
  return devFallbackBase(opts.os);
}
