import Link from "next/link";

import { Day, When } from "@/components/admin/When";
import type { MemberRow } from "@/lib/accounts/members";
import { HeldPill } from "./HeldPill";

/** Accounts, a row each. The door is a column of words, for the sign-up, the use and the last. */
export function MemberTable({
  rows,
  caption,
  now,
}: {
  rows: MemberRow[];
  caption: string;
  now: Date;
}) {
  return (
    <div className="admin__scroll" tabIndex={0} role="group" aria-label="Accounts table">
      <table className="admin__table admin-accounts__table">
        <caption className="admin-sr">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Joined</th>
            <th scope="col">Signed up on</th>
            <th scope="col">Uses</th>
            <th scope="col">
              Last <span className="admin-accounts__short">sign-in</span>
            </th>
            <th scope="col">
              Last <span className="admin-accounts__short">sign-in</span> on
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="admin__row-header">
                <Link href={`/admin/accounts/${row.id}`} className="admin-accounts__link">
                  {row.name}
                </Link>{" "}
                {row.heldAt ? <HeldPill /> : null}
              </th>
              <td className="admin-accounts__email">{row.email}</td>
              <td className="admin__when">
                <Day at={row.joinedAt} now={now} />
              </td>
              <td>{row.signedUpOn}</td>
              <td>{row.uses}</td>
              <td className="admin__when admin-accounts__last">
                {row.lastSignInAt ? <When at={row.lastSignInAt} now={now} /> : "Not known"}
              </td>
              <td>{row.lastSignInOn ?? "Not known"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
