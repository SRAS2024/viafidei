import { type NextRequest } from "next/server";

import { isMemberShow, memberSearchWords } from "@/lib/accounts/members";
import { field, openAdminForm } from "@/lib/admin/form-routes";
import { sealSearch } from "@/lib/admin/search-token";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/**
 * Searches the accounts, from the box on All accounts and on Search, and goes back to that
 * page with what it finds. Posted and sealed, so the name or address typed is in no URL
 * (src/lib/admin/search-token.ts).
 */
export async function POST(req: NextRequest) {
  const opened = await openAdminForm(req, "search.use");
  if (!opened.ok) return opened.response;
  const { form } = opened.call;
  const onList = field(form, "from") === "list";
  const page = onList ? "/admin/accounts" : "/admin/accounts/search";
  const show = field(form, "show");
  const query = new URLSearchParams(isMemberShow(show) && show !== "all" ? { show } : {});

  const typed = field(form, "q");
  const words = memberSearchWords(typed);
  if (words) {
    query.set("find", sealSearch(words));
    query.set("fresh", "1");
  } else if (typed || !onList) {
    // An empty box on the list is a wish to see everybody again.
    query.set("problem", "search");
  }
  return redirectTo(req, query.size > 0 ? `${page}?${query}` : page);
}
