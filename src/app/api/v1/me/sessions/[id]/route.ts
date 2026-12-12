import { notFound, ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { revokeAppSession } from "@/lib/auth/app-session";
import { prisma } from "@/lib/db";
import { couldBeId } from "@/lib/db/row-id";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Sign one device out (an app or a browser of this member's). */
export const DELETE = v1RouteWith<{ id: string }>(
  { policy: "apiRead", cache: "none" },
  async (ctx, { id }) => {
    const { user } = requireAuth(ctx);
    if (couldBeId(id)) {
      if (await revokeAppSession(user.id, id)) return ok(null, { status: 204 });
      const web = await prisma.session.deleteMany({ where: { id, userId: user.id } });
      if (web.count > 0) return ok(null, { status: 204 });
    }
    throw notFound("No session of yours has this id.");
  },
);
