/**
 * Second-factor form for the interactive admin sign-in (security spec item 1).
 *
 * The form carries no identity of its own — the server resolves the account
 * from the pending admin session — so there is nothing here for a client to
 * tamper with, and the code never round-trips through a URL.
 */
export function AdminTwoFactorForm({ focusCode }: { focusCode: boolean }) {
  return (
    <>
      <form method="post" action="/api/auth/admin-2fa/verify">
        <label htmlFor="code">Six-digit code</label>
        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          // `one-time-code` lets a password manager or the OS offer the code
          // from the email without it being retyped by hand.
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          aria-describedby="code-help"
          required
          // Not while a message above holds the focus: only one of the two can be read first.
          autoFocus={focusCode}
          className="field"
        />
        <button type="submit" className="btn btn--block">
          Verify and sign in
        </button>
      </form>
      <form method="post" action="/api/auth/admin-2fa/resend">
        <button type="submit" className="btn btn--quiet btn--block">
          Send a new code
        </button>
      </form>
      <form method="post" action="/api/admin/logout">
        <button type="submit" className="btn btn--quiet btn--block">
          Start again
        </button>
      </form>
    </>
  );
}
