# Google Play Console: Data safety answers for Via Fidei

Draft of 2026-12-04, for the build that will be submitted, reconciled on 2026-12-05 with the legal
lane's `docs/legal/store-privacy-answers.md` (main 1728070d) and the code. Entered in Play Console from
a CSV file on 2026-12-05 for 1.0 (11 data types, the age question among them) and on 2026-12-06 for 1.1
(Photos added: 12 types), per the orchestrator's notes; the console was not opened for this file.

**Updated 2026-12-18 for 1.5.0** (versionCode 11): **one data type is added, Personal info › Political or
religious beliefs**: collected, not shared, not processed ephemerally, **optional**, for App functionality (the
release's decisions). Since 1.5 a member may record, on each sacrament's page, the sacraments received, and for
Holy Orders the order (deacon, priest or bishop); they are kept with the account and are religious information
about the member (see `app-store-privacy.md`, "The sacraments a member records"). Nothing in the app asks for
them, so the answer is optional. The 1.4 changes below (four answers "required") are still unsent on Google Play
and go with this one: **13 types** in all. Every other answer stays. Save replaced Favorite in 1.5; what is kept
is the same, so Other user-generated content does not change (this file now says "saved content"). Sending
the changes is an attestation: it waits for the owner's yes and goes with the 1.5.0 (11) release.

**Updated 2026-12-12 for 1.4.0** (versionCode 10): **no new data type, and four answers to change.** Name,
Email address, User IDs and Other info (the age question) were entered as optional while the account was.
Since 1.2 nothing in the app works without an account, so each is now **"Data collection is required (users
can't turn off this data collection)"**. Google's help: data collected only at sign-in is optional where
people can use the app without signing in; where the app's primary functionality requires it, or any version
on Google Play does, it is required (read 2026-12-12 at the address below). 1.3.0, live today, already requires the account.

Goals with their checklists, and milestones, are in the app since 1.4: Other user-generated content,
declared already. The days a member prayed (the prayer streak) are kept with the account, the date only: App
interactions, declared already. Both are covered by the same answers: not shared, encrypted in transit,
deletable. The texts below that name what is kept and what deletion removes are 1.4's.

**Updated 2026-12-05 for 1.1.0** (versionCode 3; branch `claude/vf-apps-1.1-s2`): the app can set and
remove the account's profile photo, so **Photos and videos: Photos** is collected (optional, not
shared, deletable, App functionality and Account management). The My Parish tab shows the chosen parish's
own website; that site's own collection is the parish's (see "Not collected"). The deletion path in the
app is Profile › Account management › Delete account (in 1.4, Account management is a page of its own).

Same sources as `app-store-privacy.md`: the Agreement's Part 2 (https://etviafidei.com/privacy, in the
version 1.4 ships with, 2026-12-12, which 1.5 keeps) and the legal lane's `docs/legal/store-privacy-answers.md` on main,
adjusted to the app build. The reconciliation with the legal lane's file is at the end.

Google's definitions decide the answers: anything sent off the device is "collected"; processing only
in memory for the request is "ephemeral"; service providers that process data for the developer
(Railway, Resend, Google Workspace) are not "sharing" (https://support.google.com/googleplay/android-developer/answer/10787469).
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

**None.** Railway (hosting, database, request logs), Resend (email delivery) and Google Workspace (the support
mailbox) are service providers
acting on Averentium's instructions (Agreement 35(a)). Directions open Apple Maps or Google Maps with the
parish's address, which the person chooses to do; that is not user data being shared.

## Data collected

For every row: collected **yes**, shared **no**, processed ephemerally **no**, except where the row says
otherwise.

| Category: data type                           | Required or optional                                                    | Purposes                                                                          | What it is in the app (Agreement section)                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location: Approximate location                | Optional                                                                | App functionality                                                                 | "Parishes near me" (My Parish) and "Use my location" (the parish directory) send the location rounded to about 1 km, only to answer that request; it reaches the request logs (31(l))                                                                                                                                                                                                       |
| Personal info: Name                           | **Required** since 1.2 (the account's; a support request's is optional) | App functionality, Account management                                             | Account first and last name; the name on a support request (31(a), 31(h))                                                                                                                                                                                                                                                                                                                   |
| Personal info: Email address                  | **Required** since 1.2 (as above)                                       | App functionality, Account management, Developer communications                   | Sign-in, password reset, account emails, support replies, a rare announcement about Via Fidei (31(a), 31(h), 31(j))                                                                                                                                                                                                                                                                         |
| Personal info: User IDs                       | **Required** since 1.2                                                  | App functionality, Account management, Fraud prevention, security, and compliance | Account identifier, sign-ins, records of accepting the Agreement (31(e), 31(k))                                                                                                                                                                                                                                                                                                             |
| Personal info: Other info                     | **Required** since 1.2 (at sign-up)                                     | Account management, Fraud prevention, security, and compliance                    | **Processed ephemerally: yes.** Month and year of birth (and, from 13 to 17, that a parent or guardian agrees), sent once at sign-up only to check the age (Agreement 4); never kept. 1.4 asks for both in one field with a scroll wheel. Part 2 of the Agreement names it since the version of 2026-12-12 (31(a))                                                                          |
| Personal info: Political or religious beliefs | Optional                                                                | App functionality                                                                 | 1.5: the sacraments the member records, if any, on each sacrament's page (Baptism, Confirmation, First Holy Communion, First Confession, Anointing of the Sick, Matrimony, and Holy Orders with its order: deacon, priest or bishop), kept with the account as milestones, shown to the member alone, removable one by one and with the account (31(c), 37, 38; explicit consent, 2 and 36) |
| Messages: Other in-app messages               | Optional                                                                | App functionality                                                                 | Support requests sent from the app's Support screen (31(h))                                                                                                                                                                                                                                                                                                                                 |
| Photos and videos: Photos                     | Optional                                                                | App functionality, Account management                                             | 1.1: the profile photo a member chooses with the Android Photo Picker (no permission). The app sends the centred square (a 512 × 512 JPEG); the server keeps it with the account without any metadata and shows it on the website (31(d))                                                                                                                                                   |
| App activity: App interactions                | Required                                                                | App functionality, Fraud prevention, security, and compliance                     | The web address of each request (pages and pray-along audio asked for) in the hosting provider's request logs (31(g), 31(o)). 1.4: also the days the member prayed, kept with the account for the prayer streak: the date only, never the time or which prayer (31(c))                                                                                                                      |
| App activity: In-app search history           | Optional                                                                | App functionality                                                                 | Search words, used to answer the search; they can appear in the request logs; never saved with an account (31(m))                                                                                                                                                                                                                                                                           |
| App activity: Other user-generated content    | Optional                                                                | App functionality                                                                 | Saved content (what the member saves with Save; favorites until 1.4), journals, saved readings, goals with their checklists, and milestones (user content synced with the account), and the settings that follow the account: language, appearance, prayer language, voice and speed, the calendar's Church, My parish (31(b), 31(c))                                                       |
| App info and performance: Diagnostics         | Required                                                                | App functionality, Fraud prevention, security, and compliance                     | Server error records and security records tied to requests from the app; the app and system version every request carries (User-Agent) in the request logs (31(f), 31(g))                                                                                                                                                                                                                   |
| Device or other IDs                           | Required                                                                | Fraud prevention, security, and compliance; Account management                    | Network addresses in request counters and security records; a keyed fingerprint of the app installation's random identifier, kept 400 days (31(e), 31(f))                                                                                                                                                                                                                                   |

## Not collected (leave unchecked)

Precise location; Address; Phone number; Race and ethnicity; Sexual orientation; Payment info; Purchase history; Credit score; Other financial
info; Health info; Fitness info; Emails; SMS or MMS; Videos; Voice or sound recordings; Music
files; Other audio files; Files and docs; Calendar events; Contacts; Installed apps; Other actions; Web
browsing history; Crash logs; Other app performance data.

- Photos (1.1): only the profile photo above. The camera is never used, and `CAMERA`, `RECORD_AUDIO`
  and every `READ_MEDIA_*` permission are blocked (Play's Photo and Video Permissions policy: a
  one-time choice goes through the system picker).
- Web browsing history: the My Parish tab shows the chosen parish's own website, locked to that site, in a
  web view where the parish site's cookies stay with that site and Via Fidei does not read them
  (third-party cookies off). Via Fidei receives nothing from it; what the parish's site collects is
  under the parish's own policy. Other sites, giving pages, downloads, email and phone links open
  outside the app.
- Payment info and Purchase history: the app takes no payments of any kind (Agreement 47(b)).
- Crash logs: no crash-reporting SDK. Android vitals are Google's own collection.
- Advertising ID: not used. The release manifest has no `AD_ID` permission
  (`mobile/tools/android-permissions.txt`, enforced by `tools/check-android-release.js`).
- Other actions: Google's type is for activity "not listed here, such as gameplay, likes, and dialog
  options". The days prayed are how a person uses the app, so they are under App interactions, which is
  already declared; the form needs no new type.
- Political or religious beliefs (1.5: now collected, above): until 1.4 it was not asked as a field and listed
  here. Since 1.5 the sacraments a member may record are religious information about the member, so the type is
  declared: optional, not shared, App functionality. Saved content, journals, saved readings, goals, milestones
  and the days prayed may reveal faith too; they stay declared as Other user-generated content and App
  interactions. Members give explicit consent at sign-up through the one control "I Agree with Terms &
  Conditions", whose text says so (Agreement 2, 29, 36).

## Data deletion and account deletion

- Delete account URL: **https://etviafidei.com/account-deletion** (live, answered 200 on 2026-12-04).
  It names Via Fidei, gives the steps for the app and the website without needing the app, and says
  what is deleted and what is kept, as Google asks
  (https://support.google.com/googleplay/android-developer/answer/13327111).
- In the app (1.4 and 1.5; the same steps as 1.3, Account management now being a page of its own): Profile tab ›
  Account management › Delete account › "Delete your account?" › Delete (the app confirms first), then it
  asks for the password › Delete my account. The public page's steps say the same in all twelve languages.
- What deletion removes at once, and what stays for how long (Agreement 37 and 38): name, email,
  password, settings, saved content, journals, saved readings, goals, milestones (with the sacraments a member
  recorded, 1.5), the prayer streak, the profile photo and support conversations made while signed in go at
  once, with every sign-in. Kept for their own periods: a record without name or email that an account was
  deleted, agreement records (5 years after deletion), security records (1 year), logs (up to 90 days) and
  backups (replaced within 90 days).
- Delete data URL (for deleting some data without the account): https://etviafidei.com/support, entered on
  2026-12-05. In the app, saved content, journal entries, saved readings, goals, milestones and recorded
  sacraments can be removed one by one, and Profile › Profile settings › Erase prayer streak removes the days prayed; support
  requests sent without an account are erased on request to support@averentium.com (Agreement 38).

## Other answers in this section

- Committed to follow the Play Families Policy: **No** (the app is not designed for children; target
  audience 13 and over; see `review-and-compliance.md`).
- Independent security review: **No.**

## Reconciled with docs/legal/store-privacy-answers.md (2026-12-05; rows 1 and 4 for 1.4; row 6 for 1.5)

The legal lane's file (main 1728070d) and this file differed in four places, plus the age question that
the legal lane added on 2026-12-04. The right answer in each, from the code:

| Topic                                            | Legal lane's file                                                                                    | This file (before)                      | Right answer, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. App activity: App interactions                | Not collected                                                                                        | Collected, required                     | **Collected, required.** Every page and pray-along recording the app asks for is a `GET` whose web address the host keeps for up to 90 days (31(g)); on Google's form, which pages a person viewed are app interactions. The same logs, and since 1.4 the days prayed, are declared to Apple as Other Usage Data, so the two stores agree.                                                                                                                                                                  |
| 2. Device or other IDs                           | Network addresses only (Fraud prevention, security)                                                  | Also the app installation's fingerprint | **Both, with Account management.** The app sends its random `installId` at every sign-in, sign-up and reset (`src/api/account.ts`), and the server keeps a keyed fingerprint with the account for 400 days so a known device can still sign in during a lockout (`src/lib/auth/login-guard.ts`; 31(e)).                                                                                                                                                                                                     |
| 3. Photos and videos: Photos                     | Only "if the app lets members add a profile photo"                                                   | Not collected (1.0)                     | **1.0: not collected. 1.1: collected, optional, not shared, deletable** (App functionality, Account management): the app sets the profile photo with the system Photo Picker, so the legal lane's condition is met.                                                                                                                                                                                                                                                                                         |
| 4. Other user-generated content                  | Journal, goals, milestones, favorites                                                                | Favorites and settings                  | **Favorites, the synced settings, since 1.3 journals and saved readings, and since 1.4 goals with their checklists and milestones.** The app sends favorites, journal entries and saved readings (user content synced with the account) and `PATCH /me/settings` (language, prayer language, theme, voice, speed, My parish and, since 845e2cb0, the calendar's Church; `settingsPatchFor` in `src/sync/account.ts`), and since 1.4 goals, their checklists and milestones (`/me/goals`, `/me/milestones`). |
| 5. Personal info: Other info (age)               | Collected, ephemeral, optional                                                                       | Listed as not collected                 | **The legal lane's answer.** Google counts anything sent off the device, and its "Other info" names date of birth. The month and year go in the body of `POST /api/v1/auth/register`, are read only by `checkAge` and are stored and logged nowhere (`src/app/api/v1/auth/register/route.ts`), so: collected, ephemeral. Optional while the account was; required since 1.2.                                                                                                                                |
| 6. Personal info: Political or religious beliefs | Not collected until 1.4; since 1.5 collected, optional (updated on this branch, `claude/vf15-store`) | Not collected until 1.4                 | **1.5: collected, not shared, optional, App functionality** (the release's decisions): the optional sacrament records. Both files changed together on 2026-12-18.                                                                                                                                                                                                                                                                                                                                           |

The legal lane's file took answers 1 to 4 on 2026-12-12 (5fdfb1cc), and the four "Required" rows of the top of this
file (Name, Email address, User IDs, Other info) the same day (14489301). The two tables were then compared row by
row on the joined branch: the same 12 types, and for each the same answer to required or optional, to ephemeral and
to every purpose. For 1.5 (2026-12-18, `claude/vf15-store`) both files add Political or religious beliefs: 13 types.
