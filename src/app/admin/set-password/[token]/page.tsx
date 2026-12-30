import type { Metadata } from "next";
import Link from "next/link";

import { PageMessage } from "@/components/admin/PageMessage";
import { PasswordField } from "@/components/admin/PasswordField";
import { DIRECTORY_REFUSALS, findByLink, refusalSentence } from "@/lib/admin/directory";
import { MIN_ADMIN_PASSWORD_LENGTH } from "@/lib/admin/directory-rules";

export const metadata: Metadata = { title: "Choose a password", referrer: "same-origin" };

/** Opened from an invitation or a reset email. The page never says whose link it is. */
export default async function AdminSetPassword({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ problem?: string }>;
}) {
  const { token } = await params;
  const { problem } = await searchParams;
  const holder = await findByLink(token);
  if (!holder) {
    return (
      <div className="admin-signin">
        <h1>This link no longer works</h1>
        <p className="admin-signin__notice">{DIRECTORY_REFUSALS.link}</p>
        <p className="admin-signin__more">
          <Link href="/admin/login">Go to sign in</Link>
        </p>
      </div>
    );
  }
  const refusal =
    problem === "mismatch" ? "The two passwords are not the same." : refusalSentence(problem);
  return (
    <div className="admin-signin">
      <h1>Choose a password</h1>
      {refusal ? <PageMessage tone="problem">{refusal}</PageMessage> : null}
      <p className="admin-signin__notice" id="password-rule">
        Use at least {MIN_ADMIN_PASSWORD_LENGTH} characters. A long ordinary phrase is best. After
        this you sign in with your email address, this password and a code sent to that address.
      </p>
      <form method="post" action="/api/admin/password/set">
        <input type="hidden" name="token" value={token} />
        <label htmlFor="email">Confirm email address</label>
        <input
          id="email"
          name="email"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          required
          className="field"
        />
        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="new-password"
          minLength={MIN_ADMIN_PASSWORD_LENGTH}
          describedBy="password-rule"
        />
        <PasswordField
          id="again"
          name="again"
          label="Re-enter password"
          autoComplete="new-password"
          minLength={MIN_ADMIN_PASSWORD_LENGTH}
        />
        <button type="submit" className="btn btn--block">
          Save password
        </button>
      </form>
    </div>
  );
}
