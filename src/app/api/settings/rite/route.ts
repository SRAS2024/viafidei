import { type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { isChurchChoice, normalizeChurch } from "@/lib/content-shared/calendar/churches";
import { safeNextPath } from "@/lib/auth/safe-next";
import { RITE_COOKIE_NAME, RITE_COOKIE_OPTIONS } from "@/lib/i18n/rite-cookie";
import { redirectTo } from "@/lib/security/request";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const raw = String(form.get("rite") ?? "");
  const c = await cookies();
  const church = raw ? normalizeChurch(raw) : null;
  if (church && (isChurchChoice(raw) || church !== "roman")) {
    c.set(RITE_COOKIE_NAME, church, RITE_COOKIE_OPTIONS);
  } else {
    c.delete(RITE_COOKIE_NAME);
  }
  // Validate `next` is a safe path so an attacker can't pivot the form
  // into a redirect to an external host.
  return redirectTo(req, safeNextPath(form.get("next")) ?? "/profile/settings");
}
