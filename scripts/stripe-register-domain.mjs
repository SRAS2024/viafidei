#!/usr/bin/env node
/**
 * Registers etviafidei.com and www.etviafidei.com as payment method domains on
 * the separate "Via Fidei" Stripe account (the key Railway's viafidei service holds;
 * never Averentium LLC's, which is Help's), so Apple Pay and Google Pay show on /give (Stripe does
 * Apple's merchant validation and reads /.well-known/apple-developer-merchantid-domain-association).
 * A domain already registered is validated again instead. Registering in live mode also
 * registers the sandbox.
 *
 * The key comes from the environment only (STRIPE_SECRET_KEY, e.g. through
 * `railway run -s viafidei -- node scripts/stripe-register-domain.mjs`); it is never
 * printed. Only the outcome is printed: each domain, whether it is enabled, and the
 * Apple Pay / Google Pay status Stripe reports. `--dry-run` says what it would do.
 */

const DOMAINS = ["etviafidei.com", "www.etviafidei.com"];
const API = "https://api.stripe.com/v1/payment_method_domains";
const dryRun = process.argv.includes("--dry-run");

const key = (process.env.STRIPE_SECRET_KEY ?? "").trim();
if (!/^(sk|rk)_live_[A-Za-z0-9]{10,}$/.test(key)) {
  console.error(
    "STRIPE_SECRET_KEY is not set to a live secret or restricted key; nothing was done.",
  );
  process.exit(1);
}

async function call(method, url, body) {
  const response = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "ViaFidei-Give/1",
    },
    body,
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
}

function summary(domain) {
  const state = (name) => domain?.[name]?.status ?? "unknown";
  return `enabled=${domain?.enabled === true} apple_pay=${state("apple_pay")} google_pay=${state("google_pay")}`;
}

let failed = false;
for (const name of DOMAINS) {
  if (dryRun) {
    console.log(`${name}: would register (or validate again)`);
    continue;
  }
  const listed = await call("GET", `${API}?domain_name=${encodeURIComponent(name)}&limit=1`);
  const existing = Array.isArray(listed.json?.data) ? listed.json.data[0] : null;
  const result = existing
    ? await call("POST", `${API}/${encodeURIComponent(existing.id)}/validate`, "")
    : await call("POST", API, `domain_name=${encodeURIComponent(name)}&enabled=true`);
  if (result.status >= 200 && result.status < 300) {
    console.log(`${name}: ${existing ? "validated again" : "registered"} ${summary(result.json)}`);
  } else {
    failed = true;
    console.log(
      `${name}: Stripe answered ${result.status} (${result.json?.error?.code ?? "error"})`,
    );
  }
}
process.exit(failed ? 1 : 0);
