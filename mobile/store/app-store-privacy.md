# App Store Connect: App Privacy answers for Via Fidei

Draft of 2026-12-04, reconciled on 2026-12-05 with the legal lane's
`docs/legal/store-privacy-answers.md` (main 1728070d) and checked against the code of the build
(branch `claude/vf-apps-2026-11-28`) and of the server (main). Entered in App Store Connect on
2026-12-05 and published on 2026-12-12 at 01:54 UTC with 11 data types, on the owner's yes (the
orchestrator's notes; the console was not opened for this file).

**Updated 2026-12-18 for 1.5.0** (iOS build 11, Android versionCode 11). **One data type is added: Sensitive
Info**, linked to the member, for App Functionality, not for tracking (the release's decisions). Since 1.5 a member
may record, on each sacrament's page, the sacraments received, and for Holy Orders the order (deacon, priest or
bishop); they are kept with the account and are religious information about the member (see "The sacraments a
member records" below). Recording them is optional: nothing in the app asks for them. Every other answer stays,
and the 11 other types too. Save replaced Favorite in 1.5, but what is kept is the same, so Other User Content
does not change; this file now calls it "saved content". In App Store Connect: App Privacy › Edit › Sensitive Info
› App Functionality › linked to the user's identity: Yes › used for tracking: No › Publish. Publishing is an
attestation, so it waits for the owner's yes, and it must be done before 1.5.0 (11) is submitted, with the privacy
manifest in that build listing Sensitive Info too (row 5 of "What must be true of the submitted build").

**Updated 2026-12-11 for 1.4.0** (iOS build 10, Android versionCode 10). The 11 data types stay, all for
App Functionality, none for tracking. **One answer changes: Other Usage Data is now linked to the
member.** The days a member prayed, which make the prayer streak, are kept with the account: the date
only, never the time or which prayer. Goals with their checklists, and milestones, are in the app since
1.4; they are Other User Content, which was linked already. In App Store Connect: App Privacy › Edit ›
Other Usage Data › "linked to the user's identity": Yes › Publish. Publishing is an attestation, so it
waited for the owner's yes: published on 2026-12-12 (1.4.0 itself was never submitted).

**Updated 2026-12-05 for 1.1.0** (iOS build 3, Android versionCode 3; branch `claude/vf-apps-1.1-s2`):
the app can now set and remove the account's profile photo, so **Photos or Videos** is collected
(linked, App Functionality). The My Parish tab shows the chosen parish's own website; that site's own
collection is the parish's, not Via Fidei's (see "Not collected"). Nothing else changes; enter these
answers with the 1.1 submission (done).

Sources, and nothing else:

- The Via Fidei Agreement, which the website and the apps call the Terms & Conditions: its Part 2 (the
  Privacy Policy, sections 29 to 45), in the version 1.4 ships with (2026-12-12; 1.5 keeps it, with no new
  Agreement version), published at https://etviafidei.com/privacy and kept in
  `docs/legal/via-fidei-agreement.en.md`.
- The legal lane's `docs/legal/store-privacy-answers.md` on main. Where the two files differed, the
  answer below is the one the code supports; each difference and its reason is at the end.

Apple's definition decides the answers: data is "collected" when it leaves the device and the developer
can reach it for longer than it takes to answer the request
(https://developer.apple.com/app-store/app-privacy-details/). The hosting provider keeps request logs,
with each request's web address, for up to 90 days (Agreement 31(g), 37). That is why the rounded
location, search words and page addresses count as collected.

## Tracking

- Do you or your third-party partners use data for tracking purposes? **No.**
- The app has no third-party analytics, advertising, attribution or crash SDK (Agreement 30, 34; checked
  in `mobile/package.json` on 2026-12-05). `PrivacyInfo.xcprivacy`: `NSPrivacyTracking` false, no tracking
  domains.

## Data linked to you

| Apple data type                    | Purpose           | What it is in the app (Agreement section)                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info: Name                 | App Functionality | First and last name of an account; the name on a support request (31(a), 31(h))                                                                                                                                                                                                                                                                                                                                                                             |
| Contact Info: Email Address        | App Functionality | Account email for sign-in, password reset and account emails; the email on a support request (31(a), 31(h), 31(j))                                                                                                                                                                                                                                                                                                                                          |
| User Content: Customer Support     | App Functionality | Support requests sent from the app's Support screen (31(h))                                                                                                                                                                                                                                                                                                                                                                                                 |
| User Content: Other User Content   | App Functionality | Saved content (what the member saves with Save; favorites until 1.4), journals (the member's own entries), saved readings, goals with their checklists, milestones, and the settings that follow the account: language, appearance, prayer language, pray-along voice and speed, the calendar's Church, My parish (31(b), 31(c))                                                                                                                            |
| Identifiers: User ID               | App Functionality | Account identifier: sign-ins, security, support, and the records of accepting the Agreement with the app version (31(e), 31(k))                                                                                                                                                                                                                                                                                                                             |
| Identifiers: Device ID             | App Functionality | A keyed fingerprint (never the value) of the app installation's random identifier, so a device used before can still sign in during a lockout; kept 400 days (31(e))                                                                                                                                                                                                                                                                                        |
| Diagnostics: Other Diagnostic Data | App Functionality | Server error records and security records tied to requests from the app, such as repeated failed sign-ins (31(f), 31(g))                                                                                                                                                                                                                                                                                                                                    |
| User Content: Photos or Videos     | App Functionality | The profile photo a member chooses in the app (1.1; 31(d)), kept with the account and shown on the website too; see "The profile photo" below                                                                                                                                                                                                                                                                                                               |
| Usage Data: Other Usage Data       | App Functionality | 1.4: the days the member prayed (the prayer streak), kept with the account: the date only, never the time or which prayer (31(c)). Also, without the sign-in header, the web address of each request (pages and pray-along audio asked for), with the app's name, version and system version that every request carries (User-Agent), in the hosting provider's request logs (31(g), 31(o)). Apple takes one answer per type, so the linked part decides it |
| Sensitive Info                     | App Functionality | 1.5: the sacraments the member records, if any, on each sacrament's page (Baptism, Confirmation, First Holy Communion, First Confession, Anointing of the Sick, Matrimony, and Holy Orders with its order: deacon, priest or bishop), kept with the account as milestones and shown to the member alone; see "The sacraments a member records" below (31(c); explicit consent, 2 and 36)                                                                    |

None of these is used for tracking. None is used for advertising, marketing, analytics or personalization.
Apple's "App Functionality" purpose includes security and fraud prevention, which is why the security
records and the device fingerprint sit under it.

## Data not linked to you

| Apple data type           | Purpose           | What it is in the app (Agreement section)                                                                                                                            |
| ------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location: Coarse Location | App Functionality | "Parishes near me" (My Parish) and "Use my location" (the parish directory) send the location rounded to 2 decimals (about 1 km), without the sign-in header (31(l)) |
| Search History            | App Functionality | Search words, used to answer the search, which appear in the hosting provider's request logs (31(m))                                                                 |

Public requests (pages, search, the nearest parishes, audio) are sent without the sign-in header, so these logs
are not tied to an account. The location question itself names both buttons, in every language
(`NSLocationWhenInUseUsageDescription` in `mobile/locales/`, and the page shown before it).

## The days prayed (1.4)

- What is sent: `PATCH /api/v1/me/prayer-days`, with the dates alone. The app notes a date when the
  member marks a prayer as prayed, when Pray along reaches the end, or when a prayer (or the day's
  readings) stays open long enough to pray it. No time, no prayer, no time zone.
- What is kept: one row per member and date, while it counts toward the current streak and for 60 days
  after a streak ends (37). **Erase prayer streak** (Profile › Profile settings) and Delete account
  remove every day at once (38).
- Why Other Usage Data ("any other data about user activity in the app"): what is kept says that the
  person prayed on a date, not what they opened, tapped or how long they stayed. Apple's Product
  Interaction covers those, and Via Fidei keeps none of them with an account. If App Review sees it
  otherwise, add Product Interaction too (linked, App Functionality): the privacy policy already says
  what is kept.
- Used only to show the member their own streak. No analytics, no personalization.

## The sacraments a member records (1.5)

- What is sent: on each sacrament's page the add control ("+ Baptism", "+ Confirmation", "+ First Holy
  Communion", "+ First Confession", "+ Received Anointing of the Sick", "+ Matrimony", "+ Holy Orders", which
  asks Deacon, Priest or Bishop) records a milestone of the tier "sacrament" with the member's own account
  (`/api/v1/me/milestones`, with the sign-in header): which sacrament, and for Holy Orders which order, nothing
  else. No date of the sacrament, no parish, no minister and no other person is asked for. A record made offline
  waits on the device and is sent later.
- Where it shows: to the member alone, as a line of icons under the name (Profile), in Saved › Sacraments and in
  Profile › Milestones, and on the website for the same account. Never to other members (Agreement 10(b)).
- Removal: on the sacrament's page (it asks first; Holy Orders' sheet has "Remove Holy Orders"), in Profile ›
  Milestones, and with Delete account, at once (37, 38).
- Why Sensitive Info: Apple's Sensitive Info includes "religious or philosophical beliefs", and a record of the
  sacraments a person received, or of their ordination, is religious information about that person. Linked (it
  is the account's), App Functionality (it is shown to the member), not tracking, optional. The Agreement already
  names milestones among the faith-life data (31(c)) and takes the explicit consent to keep what may reveal
  religious beliefs (2, 29, 36), so its text needs no change for 1.5.

## The profile photo (1.1)

- Chosen only with the system photo picker (PHPicker on iOS; `allowsEditing: false` keeps it there, so
  there is no editor and no camera). PHPicker needs no photo-library permission; the
  `NSPhotoLibraryUsageDescription` string is present only for review completeness.
- The app sends one picture: the centred square, at most 512 × 512, as a JPEG
  (`src/profile/photo.ts`), to `PUT /api/v1/me/photo`. The server re-encodes it from its pixels alone,
  so no location, camera, date or other metadata is kept (docs/api-v1.md §7.7).
- It is the same photo the website shows; removing it in the app (`DELETE /api/v1/me/photo`) or
  deleting the account deletes it at once (Agreement 37, 38).
- Linked to the account, used only to show the member their own profile. Not tracking.

## Sent, but not collected in Apple's sense

- **The age question.** Creating an account asks for the month and year of birth (since 1.4 in one field
  that opens a scroll wheel) and, from 13 to 17, that a parent or guardian agrees. They travel in the
  body of `POST /api/v1/auth/register`; the server reads them only to answer that request (`checkAge` in
  `src/app/api/v1/auth/register/route.ts`): they are not stored with the account or the Agreement record
  (no such column in `prisma/schema.prisma`), not logged (a refusal logs only its reason code), and a
  request body never reaches the hosting provider's request logs. Nothing is kept beyond answering the
  request in real time, so there is no Apple row.
  (Google counts anything sent off the device: see `play-data-safety.md`, "Personal info: Other info".)
- The calendar's Church and the device's time zone also go with the public request for a day's readings,
  in its web address (covered by Other Usage Data). The Church chosen while signed in is kept with the
  account, as a setting (Other User Content).

## Not collected (leave unchecked)

Phone Number, Physical Address, Other User Contact Info, Health, Fitness, Payment Info, Credit Info, Other
Financial Info, Precise Location, Contacts, Emails or Text Messages,
Audio Data, Gameplay Content, Browsing History, Purchases, Product Interaction, Advertising Data,
Crash Data, Performance Data, Environment Scanning, Hands, Head, Other Data Types.

- Browsing History: the My Parish tab (1.1) shows the chosen parish's own website, locked to that site,
  in a web view where the parish site's cookies stay with that site and Via Fidei does not read them
  (`sharedCookiesEnabled` and third-party cookies off). Via Fidei receives nothing from it: no page
  addresses, nothing typed there.
  What the parish's site itself collects is the parish's, under its own policy. Every other site,
  every giving page, downloads, email and phone links open outside the app.
- The camera is never used: no camera module, and `CAMERA`, `RECORD_AUDIO` and every `READ_MEDIA_*`
  permission are blocked in `app.config.ts` (the Android Photo Picker needs none of them).
- Payment Info and Purchases: the app takes no payments of any kind (Agreement 47(b)).
- Crash Data and Performance Data: no crash SDK. Crash reports that Apple passes on from people who chose
  to share analytics with developers are Apple's collection (Agreement 31(p)), not the app's.
- Reminders, offline downloads, sign-in tokens, page copies, which prayers were marked as prayed and the
  list of past notifications stay on the device (Agreement 31(n)). Of the prayed marks, only the dates
  in "The days prayed" above ever leave it.
- Journals, goals and milestones work without the internet too: what is ticked or written offline waits
  on the device and is sent to the account later (Other User Content).

Note on Sensitive Info (1.5): Apple's "Sensitive Info" includes religious or philosophical beliefs. Until 1.4
the answer was "not collected": Via Fidei never asked for religious belief as a field, and what members save and
the days they pray, which may reveal it, are declared as Other User Content and Other Usage Data. **Since 1.5 it is
collected**, because a member may record the sacraments received (and the order of Holy Orders), which is
religious information about the person: Sensitive Info, linked, App Functionality, not tracking. It stays
optional and private, and members give their explicit consent at sign-up with the one control "I Agree with
Terms & Conditions", whose text says so (sections 2, 29 and 36). If App Review asks, answer in those words.

## Other App Privacy fields

- Privacy Policy URL: https://etviafidei.com/privacy (live, answered 200 on 2026-12-11; it renders Part 2
  of the Agreement). The app shows the same text as its own page, offline too: Profile › Account
  management › Privacy Policy, and before any account exists through the link at the top of Terms &
  Conditions on Create account.
- User Privacy Choices URL: https://etviafidei.com/account-deletion (live, 200 on 2026-12-11; names Via
  Fidei, gives the steps for the app and the website, and says what is deleted and what is kept).

## What must be true of the submitted build

Rows 1 to 4 were read again in the code 1.4 starts from (84329943, 2026-12-11), and rows 1, 2 and 4 again in
1.5.0's (73ab5eec, `claude/vf-apps-1.5`, 2026-12-18): both location buttons now share `findParishesNear` in
`src/parish/near.ts`, which rounds at :91 and asks without the sign-in header; no data-collecting package; no
remote notifications. The rows marked "1.4" and "1.5" are the design's; the review of the finished build must
tick them before App Privacy is published.

| Condition (legal lane's preconditions)                                                                | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Both location buttons round to 2 decimals and send no sign-in header                               | Met: `src/parish/ParishChooser.tsx` (the My Parish tab, Parishes near me) and `src/screens/parishes.ts` (the parish directory, Use my location) round with `Math.round(n * 100) / 100` and call `/parishes/near` without `auth`, only when the button is tapped. The app does not use location for the calendar region.                                                                                                                                                                                                                                                                                                                                                                               |
| 2. No data-collecting third-party SDK                                                                 | Met: no analytics, crash, advertising or attribution package; no expo-updates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3. The device description is the model only                                                           | Met: `src/api/account.ts` sends `Constants.deviceName`, which is `Build.MODEL` on Android and `UIDevice.name` on iOS; with the deployment target at iOS 16.4 and no user-assigned-device-name entitlement, iOS returns "iPhone" or "iPad". Keep it that way: expo-device's `deviceName` would send the user's own device name on Android.                                                                                                                                                                                                                                                                                                                                                             |
| 4. Notifications are local only                                                                       | Met: `enableRemoteNotifications: false`; no push token is sent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 5. `PrivacyInfo.xcprivacy` mirrors this table                                                         | **1.5: not yet.** The manifest lists the 11 types of 1.4; `NSPrivacyCollectedDataTypeSensitiveInfo` (linked, App Functionality, not tracking) must join the linked list in `app.config.ts`, and `__tests__/config.test.ts` count 12, in the app branch before 1.5.0 (11) is built. Until 1.4: met since ea86fe4b: `app.config.ts` declares Name, Email Address, User ID, Device ID, Customer Support, Other User Content and Other Diagnostic Data (linked), Coarse Location and Search History (not linked), all App Functionality, none tracking; 1.1 added Photos or Videos (linked); 1.4 moves Other Usage Data to linked. `__tests__/config.test.ts` holds the manifest to this table, 11 types. |
| The sign-up age question (month and year of birth, nothing stored) and the agreement are in the build | Met since 7655463b (`app/account/sign-up.tsx`); the server's check is live on main (`src/lib/auth/age-gate.ts`). 1.4: one field with a scroll wheel, and the one control "I Agree with Terms & Conditions" whose link opens the full text.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 1.4: the days prayed                                                                                  | The app sends dates alone to `/me/prayer-days`; Erase prayer streak and Delete account empty the list on the server and on the device.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 1.4: the text the control accepts                                                                     | Version 2026-12-12 of the Agreement is live before the app is reviewed, names the days prayed (31(c), 37) and carries the explicit consent (2, 29, 36).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 1.4: goals and milestones                                                                             | Sent with the sign-in header to the member's own account only; nothing about them is shown to other people.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 1.5: the sacraments a member records                                                                  | Sent with the sign-in header to the member's own account only (`/me/milestones`, tier sacrament); optional; shown to nobody else; removable on the page, in Milestones and with Delete account.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Reconciled with docs/legal/store-privacy-answers.md (2026-12-05; rows 2, 3 and the line below for 1.4; row 6 for 1.5)

The legal lane's file (main 1728070d) and this file differed in four places, plus the age question that
the legal lane added on 2026-12-04. The right answer in each, from the code:

| Topic                 | Legal lane's file                                                                                             | This file                                          | Right answer, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Device ID          | Only if a device-level id is stored on the server                                                             | Collected, linked                                  | **Collected, linked.** The condition is met: the app sends its random `installId` (kept in the Keychain, `src/api/session.ts`) with every sign-in, sign-up and reset request, and the server keeps a keyed fingerprint of it with the account for 400 days (`src/lib/auth/login-guard.ts`, `KNOWN_DEVICE_TTL_MS`; `src/lib/data/retention.ts`; 31(e)).                                                                                                                                                                                                                                                             |
| 2. Search History     | Not collected (search words folded into Other Usage Data)                                                     | Collected, not linked                              | **Collected, not linked.** Search goes as `GET /api/v1/search?q=…` without the sign-in header (`app/search.tsx`), so the words are in the request's web address and in the host's logs (31(m)); Apple has a type for exactly this. Other Usage Data stays for the page and audio addresses and, since 1.4, the days prayed (linked).                                                                                                                                                                                                                                                                               |
| 3. Other User Content | Journal, goals, checklists, milestones, favorites, settings                                                   | Favorites and the settings that follow the account | **1.3: also journals and saved readings.** The app sends favorites (`/me/favorites`), the member's journal entries and saved readings (`/me/journal`, `/me/readings`, user content synced with the account, 1.3) and `PATCH /me/settings` with language, prayer language, theme, pray-along voice and speed, My parish and the calendar's Church (`settingsPatchFor` in `src/sync/account.ts`). Since 845e2cb0 the calendar's Church follows the account too. **1.4: also goals with their checklists, and milestones** (`/me/goals`, `/me/milestones`), so every item in the legal lane's row is now in the apps. |
| 4. Photos or Videos   | Only "if the app lets members add a profile photo"                                                            | Not collected (1.0); collected, linked (1.1)       | **1.0: not collected** (no photo module). **1.1: collected, linked, App Functionality**: the app sets the profile photo with the system picker, so the legal lane's condition is met.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 5. The age question   | Not collected for Apple (no row); "Personal info: Other info", ephemeral, for Google                          | (not covered before)                               | **The legal lane's answer.** Month and year of birth are sent once and kept nowhere (see "Sent, but not collected" above).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 6. Sensitive Info     | Not collected until 1.4 (the note); since 1.5 collected, linked (updated on this branch, `claude/vf15-store`) | Not collected until 1.4; collected, linked (1.5)   | **1.5: collected, linked, App Functionality, not tracking** (the release's decisions): the optional sacrament records. Both files changed together on 2026-12-18.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

The legal lane's file took answers 1 to 4 and 1.4's linked Other Usage Data (the days prayed) on 2026-12-12 (branch
`claude/vf-1.4-web-legaltext`, 5fdfb1cc). Compared that day: the same 9 linked types and the same 2 not linked.
For 1.5 (2026-12-18, `claude/vf15-store`) both files add Sensitive Info: 10 linked types, the same 2 not linked,
12 in all.
