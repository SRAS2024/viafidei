import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { storableText } from "@/lib/content-shared/plain-text";
import { memberRoute } from "@/lib/http/member-route";
import { saveItem, unsaveItem, type SavedKind } from "@/lib/data/saved";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

// `id` is a PublishedContent slug, and parish slugs are long: the worker's
// slugify caps them at 80 chars, and 29 of the 1,030 local parishes already
// exceed 64 ("katedra-polowa-wojska-polskiego-…-warszaw"). A 64-char cap made
// those parishes un-favouritable — POST returned 400 "invalid", so the button
// showed a raw error instead of saving. The cap is only a cheap bound on
// request size; the real gate is entityExists(), which requires the slug to
// name a currently-published row.
const SLUG_MAX_LENGTH = 200;

// And no slug holds a character the database refuses, which would be an error, not an answer.
const itemSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(SLUG_MAX_LENGTH)
    .refine((id) => storableText(id) === id, "Not a valid slug."),
});

export function makeSavedHandlers(kind: SavedKind, list: (userId: string) => Promise<unknown>) {
  async function GET() {
    const user = await requireUser();
    if (!user) return jsonError("unauthorized");
    const items = await list(user.id);
    return jsonOk({ items });
  }

  async function POST(req: NextRequest) {
    const user = await requireUser();
    if (!user) return jsonError("unauthorized");

    const limit = await rateLimit(`saved:${kind}:${user.id}`, RATE_POLICIES.savedItem, {
      userId: user.id,
    });
    if (!limit.ok) return tooManyRequests(limit);

    // Saving keeps faith data, so it waits for the Agreement; removing never does.
    const needsAgreement = await agreementWriteRefusal(req, user.id);
    if (needsAgreement) return needsAgreement;

    const body = await readJsonBody(req);
    if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
    const parsed = itemSchema.safeParse(body.data);
    if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

    const result = await saveItem(kind, user.id, parsed.data.id);
    if (!result.ok) return jsonError("not_found");
    return jsonOk({ saved: true });
  }

  async function DELETE(req: NextRequest) {
    const user = await requireUser();
    if (!user) return jsonError("unauthorized");

    const limit = await rateLimit(`saved:${kind}:${user.id}`, RATE_POLICIES.savedItem, {
      userId: user.id,
    });
    if (!limit.ok) return tooManyRequests(limit);

    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    let candidate: { id?: string } = id ? { id } : {};
    if (!id) {
      const body = await readJsonBody<unknown>(req);
      if (body.ok) candidate = body.data as { id?: string };
    }
    const parsed = itemSchema.safeParse(candidate);
    if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

    await unsaveItem(kind, user.id, parsed.data.id);
    return jsonOk({ removed: true });
  }

  return { GET, POST: memberRoute(POST), DELETE };
}
