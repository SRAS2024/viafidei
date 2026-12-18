/**
 * Lane profile (1.4): Profile settings, Account management, Delete account, the name and
 * password pages, Log out of every device. Spread after the base dictionary, the earlier parts
 * and v14 (../../en.ts), so a key here wins: a key that changes a base word must be listed in
 * ./overrides.ts. Every language file of this part has exactly these keys (a missing or extra
 * one is a type error).
 */
export const v14aen = {
  /** The panel with the member's name, email, password and logins (Profile settings). */
  "profilePage.details": "Your details",
  /** “Log out of every device” (account.logOutEverywhere) asks first: the system's alert. */
  "account.everywhere.confirmTitle": "Log out of every device?",
  "account.everywhere.confirmBody":
    "This ends every login to your account at once: on this device, in the Via Fidei app on any other device, and in every browser. Nothing you saved is deleted. To log in again, you will need your email address and password.",
  /** Said while it is under way. */
  "account.everywhere.busy": "Logging you out of every device…",
  /** This device is offline: nothing was sent. */
  "account.everywhere.offline":
    "You're offline. Logging out of every device needs the internet, so nothing was changed. Connect to the internet and try again.",
  /** It was sent and no answer came: it may have been done all the same. */
  "account.everywhere.noAnswer":
    "No answer came back, so your devices may still be logged in. Check your connection, then try again.",
  /** The server answered that it could not. */
  "account.everywhere.failed":
    "There was a problem on our side, so your devices may still be logged in. Wait a moment, then try again.",
  /** The landing says it (src/onboarding/farewell.ts), as it does the lines below. */
  "account.everywhere.done":
    "You were logged out of every device. Log in again wherever you want to use your account.",
  /** The login here had ended before “Log out of every device” was pressed. */
  "account.everywhere.ended":
    "You were no longer logged in here, so this did not log out your other devices. Log in, then choose “Log out of every device” again.",
  /** Nobody here asked: the server ended this login (from another device, or it ran out). */
  "account.loginEnded": "You've been logged out on this device. Log in again to continue.",
  /** The login here had ended before the password was sent: nothing was deleted. */
  "account.notDeleted":
    "You were no longer logged in here, so this did not delete your account. Log in, then delete it again.",
  /** The deletion's answer was lost, and the login was found ended, as a deletion ends it. */
  "account.deletedLikely":
    "No answer came back, but your login has ended, so your account was most likely deleted. To be sure, try to log in: if you still can, delete it again.",
  /**
   * Change password, tried again after an answer was lost: the old password is refused
   * because the first try worked.
   */
  "account.passwordMaybeChanged":
    "That is not your current password. No answer came back to your last try, so it may have worked: your new password may already be in use.",
  /** A base word: the rows and buttons say “Log out”, and so does the line on the landing. */
  "account.signedOut": "You're logged out. Your saved content stays on this device.",
  /**
   * A base word: it sent the reader to Profile › Downloads, where nothing can be downloaded.
   * The button it names (downloads.download) is on the prayer's own page.
   */
  "prayAlong.offlineNotDownloaded":
    "You're offline, and this prayer's audio is not downloaded. When you're back online, choose “Download for offline” on the prayer's page to pray along offline.",
} as const;
export type V14AKey = keyof typeof v14aen;
export type V14ADict = Record<V14AKey, string>;
