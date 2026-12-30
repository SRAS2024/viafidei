import type { Metadata } from "next";
import Link from "next/link";

import { PageMessage } from "@/components/admin/PageMessage";

export const metadata: Metadata = { title: "Forgot password" };

/** The answer is the same for every address, so it never says who is an admin. */
export default async function AdminForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;
  return (
    <div className="admin-signin">
      <h1>Forgot password</h1>
      {sent === "1" ? (
        <PageMessage>
          If an admin uses that address, a link to choose a new password is on its way. It works
          once, for 24 hours.
        </PageMessage>
      ) : error === "limit" ? (
        <PageMessage tone="problem">
          That is too many requests from this connection. Try again in an hour.
        </PageMessage>
      ) : null}
      <form method="post" action="/api/admin/password/forgot">
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          name="email"
          type="email"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          required
          aria-describedby="forgot-help"
          className="field"
        />
        <button type="submit" className="btn btn--block">
          Email me a link
        </button>
      </form>
      <p className="small" id="forgot-help">
        The Super Admin’s password is not reset here. It is ADMIN_PASSWORD in the site’s settings on
        Railway.
      </p>
      <p className="admin-signin__more">
        <Link href="/admin/login">Back to sign in</Link>
      </p>
    </div>
  );
}
