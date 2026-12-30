import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageMessage } from "@/components/admin/PageMessage";
import { PasswordField } from "@/components/admin/PasswordField";
import { requireAdmin } from "@/lib/auth";
import { getPendingAdminSession } from "@/lib/auth/admin-session";
import { AdminTwoFactorForm } from "./AdminTwoFactorForm";

export const metadata: Metadata = { title: "Sign in" };

/**
 * The interactive admin sign-in, in two stages (security spec item 1): email and password,
 * then the six-digit code sent to that admin's own address.
 *
 * Which stage the page renders is decided by the SERVER — a pending
 * `AdminSession` row means the password was accepted and the second factor is
 * outstanding. It is never decided by the query string, so no one can reach
 * the code form (or skip it) by editing a URL. A pending session carries no
 * authority whatsoever until /api/auth/admin-2fa/verify promotes it.
 */
export default async function AdminLogin({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; stage?: string; notice?: string; set?: string }>;
}) {
  // Every role may manage its own sign-in, so this asks only "signed in already?".
  if (await requireAdmin({ permission: "me.manage" })) redirect("/admin?welcome=1");
  const { error, notice, set } = await searchParams;
  const pending = await getPendingAdminSession();

  if (pending) {
    return (
      <div className="admin-signin">
        <h1>Enter your code</h1>
        {/* One generic refusal for every way a code can fail — wrong, expired,
            already used, superseded, out of attempts. Naming the cause would
            tell an attacker holding a pending session which control fired. */}
        {error === "code" ? (
          <PageMessage tone="problem">That code is not valid.</PageMessage>
        ) : notice === "undelivered" ? (
          <PageMessage tone="problem">
            The code could not be delivered. Try “Send a new code” in a moment. If it keeps failing,
            check the site’s email settings.
          </PageMessage>
        ) : notice === "sent" ? (
          <PageMessage>A new code has been sent. Any earlier code no longer works.</PageMessage>
        ) : null}
        <p className="admin-signin__notice" id="code-help">
          A six-digit code has been sent to your email address on file. It is valid for five minutes
          and can be used once.
        </p>
        <AdminTwoFactorForm focusCode={!error && !notice} />
      </div>
    );
  }

  return (
    <div className="admin-signin">
      <h1>Sign in</h1>
      {error === "invalid" ? (
        <PageMessage tone="problem">
          That sign-in did not work. Check your email address and password, and try again.
        </PageMessage>
      ) : set === "1" ? (
        <PageMessage>Your password is set. Sign in with it now.</PageMessage>
      ) : null}
      <form method="post" action="/api/admin/login">
        <label htmlFor="email">Email address</label>
        {/* type="text": the Super Admin may also sign in with a username, which the browser's
            own check on an email field would refuse. */}
        <input
          id="email"
          name="email"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          required
          className="field"
        />
        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="current-password"
        />
        <button type="submit" className="btn btn--block">
          Continue
        </button>
      </form>
      <p className="admin-signin__more">
        <Link href="/admin/forgot-password">Forgot password</Link>
      </p>
      <p className="small">
        This page is for administrators of Via Fidei. Members sign in at{" "}
        <Link href="/login">the site’s sign-in page</Link>.
      </p>
    </div>
  );
}
