import type { Metadata } from "next";
import Link from "next/link";

import { AdminStatusText } from "@/components/admin/AdminStatusText";
import { DetailsFields, RoleFields } from "@/components/admin/AdminUserForms";
import { PageMessage } from "@/components/admin/PageMessage";
import {
  activeForText,
  adminStatus,
  DIRECTORY_REFUSALS,
  listAdmins,
  refusalSentence,
} from "@/lib/admin/directory";
import { ADMIN_LIMIT } from "@/lib/admin/directory-rules";
import { requireAdminPage } from "@/lib/admin/guard";
import { adminUserName } from "@/lib/admin/identity";
import { isAdminRole, ROLE_LABEL } from "@/lib/admin/permissions";

export const metadata: Metadata = { title: "Admin Users" };
export const dynamic = "force-dynamic";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string; done?: string }>;
}) {
  await requireAdminPage("admins.manage");
  const { problem, done } = await searchParams;
  const admins = await listAdmins();
  const now = new Date();
  const refusal = refusalSentence(problem);

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title">Admin Users</h1>
      </div>
      {refusal ? (
        <PageMessage tone="problem">{refusal}</PageMessage>
      ) : done === "deleted" ? (
        <PageMessage>
          Deleted. They are signed out everywhere and can no longer sign in. Their open support
          tickets go to another available admin, or back to the Queue.
        </PageMessage>
      ) : null}

      <section className="admin__section" aria-labelledby="admins-list">
        <h2 id="admins-list">Admins</h2>
        {admins.length === 0 ? (
          <p>Nobody has been added. You are the Super Admin and the only one who can sign in.</p>
        ) : (
          <div className="admin__scroll">
            <table className="admin__table admin-users__table">
              <caption>
                {admins.length} of {ADMIN_LIMIT}. The Super Admin is not counted or listed.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email address</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Active for</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((user) => (
                  <tr key={user.id}>
                    <th scope="row">
                      <Link href={`/admin/admins/${user.id}`}>{adminUserName(user)}</Link>
                    </th>
                    <td>{user.email}</td>
                    <td>{isAdminRole(user.role) ? ROLE_LABEL[user.role] : user.role}</td>
                    <td>
                      <AdminStatusText status={adminStatus(user, now)} now={now} />
                    </td>
                    <td>{activeForText(user, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin__section" aria-labelledby="admins-add">
        <h2 id="admins-add">Add admin</h2>
        {admins.length >= ADMIN_LIMIT ? (
          <p className="admin-users__full">{DIRECTORY_REFUSALS.full}</p>
        ) : (
          <form
            method="post"
            action="/api/admin/admins"
            className="admin-users__card admin-users__form"
          >
            <DetailsFields idPrefix="add" />
            <RoleFields idPrefix="add" />
            <p className="admin__hint">
              They are emailed a link to choose their password. It works once, for 24 hours.
            </p>
            <div className="admin__actions">
              <button type="submit" className="btn">
                Add admin
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
