import { When } from "@/components/admin/When";
import { agreementsOf } from "@/lib/accounts/members";
import { isSupportedLocale } from "@/lib/i18n/locales";

const LANGUAGES = new Intl.DisplayNames(["en"], { type: "language" });

/** A language of the site in English ("Tagalog" and "Latin" included), or the code as it is. */
export function languageName(code: string): string {
  return isSupportedLocale(code) ? (LANGUAGES.of(code) ?? code) : code;
}

/** The versions of the Agreement an account accepted, and an arbitration opt-out if any. */
export async function Agreements({ userId, now }: { userId: string; now: Date }) {
  const { accepted, optedOutAt } = await agreementsOf(userId);
  return (
    <>
      {optedOutAt ? (
        <p>
          They opted out of arbitration on <When at={optedOutAt} now={now} />.
        </p>
      ) : null}
      {accepted.length === 0 ? (
        <p className="admin__empty">No version of the Agreement accepted.</p>
      ) : (
        <div className="admin__scroll" tabIndex={0} role="group" aria-label="Agreements table">
          <table className="admin__table">
            <caption className="admin-sr">
              Versions of the Agreement accepted, the newest first
            </caption>
            <thead>
              <tr>
                <th scope="col">Version</th>
                <th scope="col">Accepted</th>
                <th scope="col">On</th>
                <th scope="col">App version</th>
                <th scope="col">Shown in</th>
              </tr>
            </thead>
            <tbody>
              {accepted.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="admin__row-header">
                    {row.version}
                  </th>
                  <td className="admin__when">
                    <When at={row.acceptedAt} now={now} />
                  </td>
                  <td>{row.door}</td>
                  <td>{row.appVersion ?? "None"}</td>
                  <td>{languageName(row.language)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
