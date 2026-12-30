import { STORE_PATHS } from "@/lib/download";
import type { Translator } from "@/lib/i18n/translator";
import { BADGE_GLYPHS } from "./badge-glyphs";

const BADGES = [
  { store: "ios", name: "App Store", key: "appBadges.appStore" },
  { store: "android", name: "Google Play", key: "appBadges.googlePlay" },
] as const;

/**
 * The App Store badge at the left and Google Play's at the right, in the site's own type
 * and ink. In two places only (owner, 2026-12-29): the end of the Home page and the end of
 * a signed-in member's Profile page.
 *
 * Plain links, not next/link: each answers with a redirect to a store, which must not be
 * fetched before it is asked for. The name a screen reader says is the whole phrase as the
 * language puts it ("App Store에서 다운로드"), where the badge sets the store's name apart.
 */
export function AppBadges({ t }: { t: Translator }) {
  return (
    <ul className="vf-app-badges">
      {BADGES.map(({ store, name, key }) => (
        <li key={store}>
          <a href={STORE_PATHS[store]} className="vf-app-badge" aria-label={t(key)}>
            <svg
              viewBox={BADGE_GLYPHS[store].viewBox}
              className="vf-app-badge-mark"
              aria-hidden="true"
              focusable="false"
            >
              <path d={BADGE_GLYPHS[store].path} fill="currentColor" />
            </svg>
            <span className="vf-app-badge-words">
              <span className="vf-app-badge-lead">{t(`${key}Lead`)}</span>
              <span className="vf-app-badge-store" lang="en">
                {name}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
