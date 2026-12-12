import Link from "next/link";
import { getBadgeForGoalSlug } from "@/components/icons/SacramentBadges";
import { colon } from "@/lib/i18n/typography";

export type ProfileBadge = {
  id: string;
  title: string;
  templateSlug: string | null;
};

type Props = {
  /** The member's milestones in the order to show them (listBadgesForUser). */
  badges: ProfileBadge[];
  /** What the page with all of them is called, in the reader's language. */
  label: string;
  /** The page's language. */
  locale: string;
};

/**
 * The badges under the member's name on /profile, one for each finished sacrament or
 * consecration goal, and a link to their milestones. Only a goal made from a ready-made one
 * earns a badge, and the site no longer offers those, so nothing stands here for a member
 * who has none.
 */
export function ProfileBadgeStrip({ badges, label, locale }: Props) {
  const shown = badges.flatMap((b) => {
    const Badge = getBadgeForGoalSlug(b.templateSlug);
    return Badge ? [{ ...b, Badge }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <Link
      href="/profile/milestones"
      aria-label={`${label}${colon(locale)}${shown.map((b) => b.title).join(", ")}`}
      className="mt-2 inline-flex flex-wrap items-center justify-center gap-3 rounded-sm px-2 py-1 transition hover:bg-ink/5"
    >
      {shown.map(({ id, title, Badge }) => (
        <span key={id} title={title} className="text-ink">
          <Badge size={36} />
        </span>
      ))}
    </Link>
  );
}
