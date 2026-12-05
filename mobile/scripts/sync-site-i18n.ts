/**
 * Copies the website's interface dictionaries (src/lib/i18n/dictionaries) into the app, so
 * the app says exactly what the website says for every shared word.
 *
 *   npm run i18n:sync                        from this checkout's website (../src)
 *   npm run i18n:sync -- --from <dir|ref>    from another checkout of the website, or a branch
 *                                            or commit of this repository: a website branch
 *                                            the app goes with that is not merged here yet
 *   npm run i18n:check                       fails (exit 1) when the copies differ
 *
 * en.json holds every English string; each other locale holds only the strings that differ
 * from English (the website itself falls back to English for the rest), which keeps the app
 * small. The check also fails when the website's language list and the app's differ.
 *
 * A copy made with --from records its source in src/i18n/site/source.json ({ ref, commit }).
 * The check accepts the copy when it matches this checkout's website or, while that file
 * exists, the recorded commit's dictionaries (read from git, so no other checkout is needed).
 * Once that website branch is merged here, `npm run i18n:sync` (no --from) removes the file.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { SUPPORTED_LOCALES as APP_LOCALES } from "../src/i18n/locales";

type Dict = Record<string, string>;
type Site = { locales: readonly string[]; dictionaries: Record<string, Dict> };
type Source = { ref: string; commit: string };

const MOBILE = path.join(__dirname, "..");
const REPO = path.join(MOBILE, "..");
const OUT = path.join(MOBILE, "src", "i18n", "site");
const SOURCE_FILE = path.join(OUT, "source.json");

function sorted(obj: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.keys(obj)
      .sort()
      .map((k) => [k, obj[k]]),
  );
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
}

/** The website's dictionaries and language list, from a checkout (or an extracted copy). */
async function loadSite(root: string): Promise<Site> {
  const i18n = path.join(root, "src", "lib", "i18n");
  const dicts = (await import(pathToFileURL(path.join(i18n, "dictionaries", "index.ts")).href)) as {
    DICTIONARIES: Record<string, Dict>;
  };
  const locales = (await import(pathToFileURL(path.join(i18n, "locales.ts")).href)) as {
    SUPPORTED_LOCALES: readonly string[];
  };
  return { locales: locales.SUPPORTED_LOCALES, dictionaries: dicts.DICTIONARIES };
}

/** A commit's src/lib/i18n, extracted from git into a temporary folder (removed after). */
async function loadCommit(commit: string): Promise<Site> {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "vf-site-i18n-"));
  try {
    const tar = path.join(tmp, "i18n.tar");
    git(REPO, ["archive", "--format=tar", "-o", tar, commit, "src/lib/i18n"]);
    execFileSync("tar", ["-xf", tar, "-C", tmp]);
    return await loadSite(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function buildSiteFiles(site: Site): Record<string, string> {
  const en = site.dictionaries.en!;
  const files: Record<string, string> = {};
  for (const locale of site.locales) {
    const dict = site.dictionaries[locale]!;
    const body =
      locale === "en"
        ? sorted(en)
        : sorted(Object.fromEntries(Object.entries(dict).filter(([k, v]) => en[k] !== v)));
    files[`${locale}.json`] = JSON.stringify(body, null, 2) + "\n";
  }
  return files;
}

/** What differs between the app's copy and `site` (nothing = the copy is that website's). */
function differences(site: Site): string[] {
  const problems: string[] = [];
  if (JSON.stringify([...site.locales]) !== JSON.stringify([...APP_LOCALES])) {
    problems.push(
      `language lists differ: website ${site.locales.join(",")} / app ${APP_LOCALES.join(",")}`,
    );
  }
  for (const [name, text] of Object.entries(buildSiteFiles(site))) {
    const file = path.join(OUT, name);
    const current = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (current !== text) problems.push(`${name} is out of date with the website`);
  }
  return problems;
}

function recordedSource(): Source | null {
  if (!existsSync(SOURCE_FILE)) return null;
  const s = JSON.parse(readFileSync(SOURCE_FILE, "utf8")) as Partial<Source>;
  return typeof s.commit === "string" && /^[0-9a-f]{40}$/.test(s.commit)
    ? { ref: typeof s.ref === "string" ? s.ref : s.commit, commit: s.commit }
    : null;
}

/** `--from <dir|ref>`: the site to copy and the source to record (null = this checkout). */
async function siteFrom(arg: string | undefined): Promise<{ site: Site; source: Source | null }> {
  if (!arg) return { site: await loadSite(REPO), source: null };
  const dir = path.resolve(arg);
  if (existsSync(path.join(dir, "src", "lib", "i18n", "dictionaries", "index.ts"))) {
    // Another checkout: only its committed words are recorded, so they must be committed.
    if (git(dir, ["status", "--porcelain", "--", "src/lib/i18n"])) {
      throw new Error(`${dir} has uncommitted changes in src/lib/i18n: commit them first`);
    }
    const commit = git(dir, ["rev-parse", "HEAD"]);
    const ref = git(dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
    return { site: await loadSite(dir), source: { ref, commit } };
  }
  const commit = git(REPO, ["rev-parse", "--verify", `${arg}^{commit}`]);
  return { site: await loadCommit(commit), source: { ref: arg, commit } };
}

async function main(): Promise<void> {
  const check = process.argv.includes("--check");
  const at = process.argv.indexOf("--from");
  const from = at >= 0 ? process.argv[at + 1] : undefined;

  if (check) {
    const here = differences(await loadSite(REPO));
    if (!here.length) {
      console.log("i18n: the app's copy matches the website");
      return;
    }
    const source = recordedSource();
    if (source) {
      let site: Site | null = null;
      try {
        site = await loadCommit(source.commit);
      } catch {
        here.push(`the recorded source ${source.ref} @ ${source.commit} is not in this repository`);
      }
      if (site) {
        const there = differences(site);
        if (!there.length) {
          console.log(
            `i18n: the app's copy matches ${source.ref} @ ${source.commit.slice(0, 8)} (src/i18n/site/source.json), not yet merged here`,
          );
          return;
        }
        here.push(...there.map((p) => `${p} (${source.ref})`));
      }
    }
    console.error(here.map((p) => `i18n: ${p}`).join("\n"));
    console.error("Run `npm run i18n:sync` in mobile/ and commit the result.");
    process.exit(1);
  }

  const { site, source } = await siteFrom(from);
  const problems = differences(site).filter((p) => p.startsWith("language lists differ"));
  if (problems.length) {
    console.error(problems.map((p) => `i18n: ${p}`).join("\n"));
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(buildSiteFiles(site))) {
    writeFileSync(path.join(OUT, name), text);
  }
  if (source) writeFileSync(SOURCE_FILE, JSON.stringify(source, null, 2) + "\n");
  else rmSync(SOURCE_FILE, { force: true });
  console.log(
    `i18n: wrote ${OUT}${source ? ` from ${source.ref} @ ${source.commit.slice(0, 8)}` : ""}`,
  );
}

main().catch((e: unknown) => {
  console.error(`i18n: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
