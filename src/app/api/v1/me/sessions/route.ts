import { ok, requireAuth, v1Route } from "@/lib/api-v1/http";
import { listAppSessions } from "@/lib/auth/app-session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Every place the member is signed in: apps and browsers, most recently used first. */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  const [apps, browsers] = await Promise.all([
    listAppSessions(user.id),
    prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      select: { id: true, deviceLabel: true, createdAt: true, lastSeenAt: true },
    }),
  ]);
  const sessions = [
    ...apps.map((s) => ({
      id: s.id,
      device: s.deviceName,
      platform: s.platform,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastSeenAt.toISOString(),
      current: s.id === session.id,
    })),
    ...browsers.map((s) => ({
      id: s.id,
      device: s.deviceLabel ?? "Browser",
      platform: "web",
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: (s.lastSeenAt ?? s.createdAt).toISOString(),
      current: false,
    })),
  ].sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
  return ok({ sessions });
});
