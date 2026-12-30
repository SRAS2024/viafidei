import Link from "next/link";

import { When } from "@/components/admin/When";
import { memberName } from "@/lib/accounts/member-actions";
import {
  SIGN_IN_DOOR_LABELS,
  SIGN_IN_KIND_LABELS,
  type MemberSignInRow,
} from "@/lib/accounts/sign-ins";

/** Sign-ups and sign-ins, a row each. `who` is left out on one account's own page. */
export function SignInTable({
  rows,
  caption,
  now,
  who = true,
}: {
  rows: MemberSignInRow[];
  caption: string;
  now: Date;
  who?: boolean;
}) {
  return (
    <div className="admin__scroll" tabIndex={0} role="group" aria-label="Sign-ins table">
      <table className="admin__table">
        <caption className="admin-sr">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            {who ? <th scope="col">Who</th> : null}
            <th scope="col">What</th>
            <th scope="col">On</th>
            <th scope="col">Device</th>
            <th scope="col">App version</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="admin__row-header admin__when">
                <When at={row.at} now={now} />
              </th>
              {who ? (
                <td>
                  <Link href={`/admin/accounts/${row.member.id}`} className="admin-accounts__link">
                    {memberName(row.member) || row.member.email}
                  </Link>
                  <span className="small admin-accounts__address">{row.member.email}</span>
                </td>
              ) : null}
              <td className="admin-accounts__short">{SIGN_IN_KIND_LABELS[row.kind]}</td>
              <td className="admin-accounts__short">{SIGN_IN_DOOR_LABELS[row.door]}</td>
              <td>{row.deviceLabel ?? "Not known"}</td>
              <td>{row.appVersion ?? (row.door === "website" ? "None" : "Not known")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
