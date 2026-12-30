import Link from "next/link";

import { When } from "@/components/admin/When";
import type { MemberActionRow } from "@/lib/accounts/member-actions";

/** What admins did to accounts, a row each. `whom` is left out on one account's own page. */
export function ActionTable({
  rows,
  caption,
  now,
  whom = true,
}: {
  rows: MemberActionRow[];
  caption: string;
  now: Date;
  whom?: boolean;
}) {
  return (
    <div className="admin__scroll" tabIndex={0} role="group" aria-label="Actions table">
      <table className="admin__table">
        <caption className="admin-sr">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Who</th>
            <th scope="col">What</th>
            {whom ? <th scope="col">To whom</th> : null}
            <th scope="col">Why</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="admin__row-header admin__when">
                <When at={row.at} now={now} />
              </th>
              <td>{row.adminName}</td>
              <td>{row.what}</td>
              {whom ? (
                <td>
                  {row.member.name !== null ? (
                    <Link
                      href={`/admin/accounts/${row.member.id}`}
                      className="admin-accounts__link"
                    >
                      {row.member.name}
                    </Link>
                  ) : (
                    <>
                      A deleted account
                      <br />
                      <span className="admin__code">{row.member.id}</span>
                    </>
                  )}
                </td>
              ) : null}
              <td>
                <Why row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The reason from the list, then the note as it was written. */
function Why({ row }: { row: MemberActionRow }) {
  if (row.reason === null && row.note === null) return <>Nothing written</>;
  return (
    <>
      {row.reason !== null ? <>{row.reason}.</> : null}
      {row.reason !== null && row.note !== null ? <br /> : null}
      {row.note !== null ? <span className="admin-accounts__note">{row.note}</span> : null}
    </>
  );
}
