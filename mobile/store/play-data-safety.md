# Google Play Console: Data safety answers for Via Fidei

Draft of 2026-12-04, for the build that will be submitted, reconciled on 2026-12-05 with the legal
lane's `docs/legal/store-privacy-answers.md` (main 1728070d) and the code. Not entered anywhere yet.

**Updated 2026-12-05 for 1.1.0** (versionCode 3; branch `claude/vf-apps-1.1-s2`): the app can set and
remove the account's profile photo, so **Photos and videos: Photos** is collected (optional, not
shared, deletable, App functionality and Account management). The Parish tab shows the chosen parish's
own website; that site's own collection is the parish's (see "Not collected"). The deletion path in the
app is now Profile › Account management › Delete account.

Same sources as `app-store-privacy.md`: the Agreement's Part 2 (https://etviafidei.com/privacy, version
2026-12-04) and the legal lane's `docs/legal/store-privacy-answers.md` on main, adjusted to the app build.
The reconciliation with the legal lane's file is at the end.

Google's definitions decide the answers: anything sent off the device is "collected"; processing only
in memory for the request is "ephemeral"; service providers that process data for the developer
(Railway, Resend) are not "sharing" (https://support.google.com/googleplay/android-developer/answer/10787469).
The hosting provider's request logs keep each request's web address for up to 90 days (Agreement 31(g),
37), so nothing below is ephemeral except the month and year of birth, which travel only in a request's
body and are kept nowhere.

## Data collection and security

- Does your app collect or share any of the required user data types? **Yes.**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only; Agreement 42).
- Which of the following methods of account creation does your app support? **Username and password**
  (an email address and a password). Accounts can also be made on the website.
- Do you provide a way for users to request that their data is deleted? **Yes.**

## Data shared with third parties

**None.** Railway (hosting, database, request logs) and Resend (email delivery) are service providers
acting on Averentium's instructions (Agreement 35(a)). Directions open Apple Maps or Google Maps with the
parish's address, which the person chooses to do; that is not user data being shared.

## Data collected

For every row: collected **yes**, shared **no**, processed ephemerally **no**, except where the row says
otherwise.

| Category: data type                        | Required or optional                                | Purposes                                                                          | What it is in the app (Agreement section)                                                                                                                                                                                                    |
| ------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location: Approximate location             | Optional                                            | App functionality                                                                 | "Near me" on the Parish tab sends the location rounded to about 1 km, only to answer that request; it reaches the request logs (31(l))                                                                                                       |
| Personal info: Name                        | Optional (only for an account or a support request) | App functionality, Account management                                             | Account first and last name; the name on a support request (31(a), 31(h))                                                                                                                                                                    |
| Personal info: Email address               | Optional (as above)                                 | App functionality, Account management, Developer communications                   | Sign-in, password reset, account and security emails, support replies, a rare announcement about Via Fidei (31(a), 31(h), 31(j))                                                                                                             |
| Personal info: User IDs                    | Optional (account)                                  | App functionality, Account management, Fraud prevention, security, and compliance | Account identifier, sign-ins, records of accepting the Agreement (31(e), 31(k))                                                                                                                                                              |
| Personal info: Other info                  | Optional (only for an account)                      | Account management, Fraud prevention, security, and compliance                    | **Processed ephemerally: yes.** Month and year of birth (and, from 13 to 17, that a parent or guardian agrees), sent once at sign-up only to check the age (Agreement 4); never kept. Part 2 of the Agreement names it from its next version |
| Messages: Other in-app messages            | Optional                                            | App functionality                                                                 | Support requests sent from the app's Support screen (31(h))                                                                                                                                                                                  |
| Photos and videos: Photos                  | Optional                                            | App functionality, Account management                                             | 1.1: the profile photo a member chooses with the Android Photo Picker (no permission). The app sends the centred square (a 512 × 512 JPEG); the server keeps it with the account without any metadata and shows it on the website (31(d))    |
| App activity: App interactions             | Required                                            | App functionality, Fraud prevention, security, and compliance                     | The web address of each request (pages and pray-along audio asked for) in the hosting provider's request logs (31(g), 31(o))                                                                                                                 |
| App activity: In-app search history        | Optional                                            | App functionality                                                                 | Search words, used to answer the search; they can appear in the request logs; never saved with an account (31(m))                                                                                                                            |
| App activity: Other user-generated content | Optional                                            | App functionality                                                                 | Favorites, journals and saved readings (user content synced with the account), and the settings that follow the account: language, appearance, prayer language, voice and speed, the calendar's Church, My parish (31(b), 31(c))             |
| App info and performance: Diagnostics      | Required                                            | App functionality, Fraud prevention, security, and compliance                     | Server error records and security records tied to requests from the app; the app and system version every request carries (User-Agent) in the request logs (31(f), 31(g))                                                                    |
| Device or other IDs                        | Required                                            | Fraud prevention, security, and compliance; Account management                    | Network addresses in request counters and security records; a keyed fingerprint of the app installation's random identifier, kept 400 days (31(e), 31(f))                                                                                    |

## Not collected (leave unchecked)

Precise location; Address; Phone number; Race and ethnicity; Political or religious beliefs (see the
note); Sexual orientation; Payment info; Purchase history; Credit score; Other financial
info; Health info; Fitness info; Emails; SMS or MMS; Videos; Voice or sound recordings; Music
files; Other audio files; Files and docs; Calendar events; Contacts; Installed apps; Other actions; Web
browsing history; Crash logs; Other app performance data.

- Photos (1.1): only the profile photo above. The camera is never used, and `CAMERA`, `RECORD_AUDIO`
  and every `READ_MEDIA_*` permission are blocked (Play's Photo and Video Permissions policy: a
  one-time choice goes through the system picker).
- Web browsing history: the Parish tab shows the chosen parish's own website, locked to that site, in a
  web view where the parish site's cookies stay with that site and Via Fidei does not read them
  (third-party cookies off). Via Fidei receives nothing from it; what the parish's site collects is
  under the parish's own policy. Other sites, giving pages, downloads, email and phone links open
  outside the app.
- Payment info and Purchase history: the app takes no payments of any kind (Agreement 47(b)).
- Crash logs: no crash-reporting SDK. Android vitals are Google's own collection.
- Advertising ID: not used. The release manifest has no `AD_ID` permission
  (`mobile/tools/android-permissions.txt`, enforced by `tools/check-android-release.js`).
- Political or religious beliefs: not asked as a field. Saved favorites, journals and saved readings may reveal faith; they are
  declared as Other user-generated content, with explicit consent at sign-up (Agreement 29, 36).

## Data deletion and account deletion

- Delete account URL: **https://etviafidei.com/account-deletion** (live, answered 200 on 2026-12-04).
  It names Via Fidei, gives the steps for the app and the website without needing the app, and says
  what is deleted and what is kept, as Google asks
  (https://support.google.com/googleplay/android-developer/answer/13327111).
- In the app (1.3): Profile tab › Account management › Delete account › "Delete your account?" ›
  Delete (the app confirms first), then it asks for the password › Delete my account. The
  public page's steps say the same in all twelve languages (website branch `claude/vf-api-1.1`).
- What deletion removes at once, and what stays for how long (Agreement 37 and 38): name, email,
  password, settings, favorites, journals, saved readings, the profile photo and support conversations made while signed in go at
  once, with every sign-in. Kept for their own periods: a record without name or email that an account was deleted,
  agreement records (5 years after deletion), security records (1 year), logs (up to 90 days) and
  backups (replaced within 90 days).
- Delete data URL (optional, for deleting some data without the account): leave empty. Favorites can be
  removed one by one in the app (journal entries and saved readings too); support requests sent without an account are erased on request to
  support@averentium.com (Agreement 38).

## Other answers in this section

- Committed to follow the Play Families Policy: **No** (the app is not designed for children; target
  audience 13 and over; see `review-and-compliance.md`).
- Independent security review: **No.**

## Reconciled with docs/legal/store-privacy-answers.md (2026-12-05)

The legal lane's file (main 1728070d) and this file differed in four places, plus the age question that
the legal lane added on 2026-12-04. The right answer in each, from the code:

| Topic                              | Legal lane's file                                   | This file (before)                      | Right answer, and why                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | --------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. App activity: App interactions  | Not collected                                       | Collected, required                     | **Collected, required.** Every page and pray-along recording the app asks for is a `GET` whose web address the host keeps for up to 90 days (31(g)); on Google's form, which pages a person viewed are app interactions. The same logs are declared to Apple as Other Usage Data, so the two stores agree.                                                                                              |
| 2. Device or other IDs             | Network addresses only (Fraud prevention, security) | Also the app installation's fingerprint | **Both, with Account management.** The app sends its random `installId` at every sign-in, sign-up and reset (`src/api/account.ts`), and the server keeps a keyed fingerprint with the account for 400 days so a known device can still sign in during a lockout (`src/lib/auth/login-guard.ts`; 31(e)).                                                                                                 |
| 3. Photos and videos: Photos       | Only "if the app lets members add a profile photo"  | Not collected (1.0)                     | **1.0: not collected. 1.1: collected, optional, not shared, deletable** (App functionality, Account management): the app sets the profile photo with the system Photo Picker, so the legal lane's condition is met.                                                                                                                                                                                     |
| 4. Other user-generated content    | Journal, goals, milestones, favorites               | Favorites and settings                  | **Favorites, the synced settings and, since 1.3, journals and saved readings.** The app sends favorites, journal entries and saved readings (user content synced with the account) and `PATCH /me/settings` (language, prayer language, theme, voice, speed, My parish and, since 845e2cb0, the calendar's Church; `settingsPatchFor` in `src/sync/account.ts`); goals and milestones are website-only. |
| 5. Personal info: Other info (age) | Collected, ephemeral, optional                      | Listed as not collected                 | **The legal lane's answer.** Google counts anything sent off the device, and its "Other info" names date of birth. The month and year go in the body of `POST /api/v1/auth/register`, are read only by `checkAge` and are stored and logged nowhere (`src/app/api/v1/auth/register/route.ts`), so: collected, ephemeral.                                                                                |

The legal lane's file should take answers 1 to 4 for the apps; this file now has answer 5.
