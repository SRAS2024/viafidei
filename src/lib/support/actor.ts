import type { Prisma, PrismaClient } from "@prisma/client";
import { adminUserName, identityOf, SUPER_ADMIN_ID } from "@/lib/admin/identity";
import { can } from "@/lib/admin/permissions";
import type { AdminPrincipal } from "@/lib/auth/admin";

/**
 * Who is working the desk, and who may be given a ticket. An admin is named on a ticket by an
 * id and a name: "super" for the Super Admin, whose credentials are the server's own, or the
 * id of an invited admin. The name is copied onto everything they do when they do it, so the
 * name of an admin who is later deleted stays on their work.
 */

export { SUPER_ADMIN_ID };
export const SUPER_ADMIN_NAME = "Super Admin";

/** `assignedById` when the desk itself, not a person, gave out a ticket. */
export const ROUTING_ID = "routing";

/** The name an automatic change is shown with. */
export const DESK_NAME = "Via Fidei";

export type SupportActor = {
  id: string;
  name: string;
  /** Goes into the audit trail. */
  handle: string;
  /** The Super Admin, who may also edit and delete other admins' notes. */
  superAdmin: boolean;
};

export type SupportAdmin = { id: string; name: string };

const clip = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 120);

/** The admin behind a signed-in session. */
export function supportActor(admin: AdminPrincipal): SupportActor {
  const superAdmin = admin.role === "SUPER_ADMIN";
  return {
    id: superAdmin ? SUPER_ADMIN_ID : admin.id,
    name: superAdmin ? SUPER_ADMIN_NAME : clip(admin.name) || admin.username,
    handle: admin.username,
    superAdmin,
  };
}

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * The invited admins who can sign in now and may answer tickets, by name: nobody disabled,
 * deleted, or who never accepted their invitation.
 */
async function invitedSupportAdmins(db: Db): Promise<SupportAdmin[]> {
  const users = await db.adminUser.findMany({
    where: { deletedAt: null, disabledAt: null, passwordHash: { not: null } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
  });
  return users
    .filter((user) => identityOf(user) !== null && can(user.role, "support.write"))
    .map((user) => ({ id: user.id, name: clip(adminUserName(user)) || (user.email ?? user.id) }));
}

/** Every admin a ticket can be given to: the Super Admin first, then the invited ones. */
export async function activeSupportAdmins(db: Db): Promise<SupportAdmin[]> {
  return [{ id: SUPER_ADMIN_ID, name: SUPER_ADMIN_NAME }, ...(await invitedSupportAdmins(db))];
}

export async function activeSupportAdmin(db: Db, id: string): Promise<SupportAdmin | null> {
  if (id.length === 0 || id.length > 64) return null;
  return (await activeSupportAdmins(db)).find((admin) => admin.id === id) ?? null;
}
