import Link from "next/link";
import { headers } from "next/headers";
import { SOME_TEXT_LICENSED_ELSEWHERE } from "@/lib/content-shared/sources/catalogue";
import { visibleFooterLinks } from "@/lib/footer-links";
import { getTranslator } from "@/lib/i18n/server";

/**
 * The foot of every public page: a few small links (Give, Support and Privacy now;
 * Sources once its page exists, see @/lib/footer-links), then the copyright line. A
 * page the apps opened leaves out Give.
 * The links are a list inside a named navigation landmark, so VoiceOver says how many
 * there are and the landmarks rotor finds them; each is at least 44 pixels tall.
 */
export async function Footer() {
  const { t } = await getTranslator();
  // Opened from the apps (middleware's app marker): no Give link.
  const fromApp = (await headers()).get("x-vf-app") === "1";
  const links = visibleFooterLinks(undefined, { fromApp });
  return (
    <footer className="mt-10 border-t border-ink/10 bg-paper/40">
      <div className="mx-auto max-w-6xl px-[min(1rem,5vw)] py-6 text-center sm:px-6">
        {links.length > 0 ? (
          <nav aria-label={t("footer.links")} className="vf-footer-nav">
            <ul className="vf-footer-links">
              {links.map((link) => (
                <li key={link.key}>
                  <Link href={link.href} className="vf-footer-link">
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <p className="vf-fineprint">
          {t(SOME_TEXT_LICENSED_ELSEWHERE ? "footer.copyrightNoted" : "footer.copyright", {
            year: new Date().getFullYear(),
          })}
        </p>
      </div>
    </footer>
  );
}
