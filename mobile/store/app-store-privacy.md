# App Store Connect: App Privacy answers for Via Fidei

Draft of 2026-12-04, reconciled on 2026-12-05 with the legal lane's
`docs/legal/store-privacy-answers.md` (main 1728070d) and checked against the code of the build
(branch `claude/vf-apps-2026-11-28`) and of the server (main). Not entered anywhere yet.

**Updated 2026-12-05 for 1.1.0** (iOS build 3, Android versionCode 3; branch `claude/vf-apps-1.1-s2`):
the app can now set and remove the account's profile photo, so **Photos or Videos** is collected
(linked, App Functionality). The Parish tab shows the chosen parish's own website; that site's own
collection is the parish's, not Via Fidei's (see "Not collected"). Nothing else changes; enter these
answers with the 1.1 submission.

Sources, and nothing else:

- The Via Fidei Agreement, Part 2 (Privacy Policy, sections 29 to 45), version 2026-12-04, as published at
  https://etviafidei.com/privacy and kept in `docs/legal/via-fidei-agreement.en.md` on main.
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

| Apple data type                    | Purpose           | What it is in the app (Agreement section)                                                                                                                                                                                       |
| ---------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info: Name                 | App Functionality | First and last name of an account; the name on a support request (31(a), 31(h))                                                                                                                                                 |
| Contact Info: Email Address        | App Functionality | Account email for sign-in, password reset and account emails; the email on a support request (31(a), 31(h), 31(j))                                                                                                              |
| User Content: Customer Support     | App Functionality | Support requests sent from the app's Support screen (31(h))                                                                                                                                                                     |
| User Content: Other User Content   | App Functionality | Favorites, journals (the member's own entries) and saved readings, and the settings that follow the account: language, appearance, prayer language, pray-along voice and speed, the calendar's Church, My parish (31(b), 31(c)) |
| Identifiers: User ID               | App Functionality | Account identifier: sign-ins, security, support, and the records of accepting the Agreement with the app version (31(e), 31(k))                                                                                                 |
| Identifiers: Device ID             | App Functionality | A keyed fingerprint (never the value) of the app installation's random identifier, so a device used before can still sign in during a lockout; kept 400 days (31(e))                                                            |
| Diagnostics: Other Diagnostic Data | App Functionality | Server error records and security records tied to requests from the app, such as repeated failed sign-ins (31(f), 31(g))                                                                                                        |
| User Content: Photos or Videos     | App Functionality | The profile photo a member chooses in the app (1.1; 31(d)), kept with the account and shown on the website too; see "The profile photo" below                                                                                   |

None of these is used for tracking. None is used for advertising, marketing, analytics or personalization.
Apple's "App Functionality" purpose includes security and fraud prevention, which is why the security
records and the device fingerprint sit under it.

## Data not linked to you

| Apple data type              | Purpose           | What it is in the app (Agreement section)                                                                                                                                                                              |
| ---------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location: Coarse Location    | App Functionality | "Near me" on the Parish tab sends the location rounded to 2 decimals (about 1 km), without the sign-in header (31(l))                                                                                                  |
| Search History               | App Functionality | Search words, used to answer the search, which appear in the hosting provider's request logs (31(m))                                                                                                                   |
| Usage Data: Other Usage Data | App Functionality | The web address of each request (pages and pray-along audio asked for), with the app's name, version and system version that every request carries (User-Agent), in the hosting provider's request logs (31(g), 31(o)) |

Public requests (pages, search, "Near me", audio) are sent without the sign-in header, so these logs are
not tied to an account.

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

- **The age question.** Creating an account asks for the month and year of birth (and, from 13 to 17,
  that a parent or guardian agrees). They travel in the body of `POST /api/v1/auth/register`; the server
  reads them only to answer that request (`checkAge` in `src/app/api/v1/auth/register/route.ts`): they are
  not stored with the account or the Agreement record (no such column in `prisma/schema.prisma`), not
  logged (a refusal logs only its reason code), and a request body never reaches the hosting provider's
  request logs. Nothing is kept beyond answering the request in real time, so there is no Apple row.
  (Google counts anything sent off the device: see `play-data-safety.md`, "Personal info: Other info".)
- The calendar's Church and the time zone also go with the public request for a day's readings, in its
  web address (covered by Other Usage Data). The Church chosen while signed in is kept with the account,
  as a setting (Other User Content).

## Not collected (leave unchecked)

Phone Number, Physical Address, Other User Contact Info, Health, Fitness, Payment Info, Credit Info, Other
Financial Info, Precise Location, Sensitive Info (see the note), Contacts, Emails or Text Messages,
Audio Data, Gameplay Content, Browsing History, Purchases, Product Interaction, Advertising Data,
Crash Data, Performance Data, Environment Scanning, Hands, Head, Other Data Types.

- Browsing History: the Parish tab (1.1) shows the chosen parish's own website, locked to that site,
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
- Reminders, offline downloads, sign-in tokens and page copies stay on the device (Agreement 31(n)).

Note on Sensitive Info (from the legal lane, unchanged): Apple's "Sensitive Info" includes religious or
philosophical beliefs. Via Fidei never asks for religious belief as a field. What members save may
reveal it; that is declared as Other User Content, and members give explicit consent at sign-up
(Agreement 29, 36). If App Review asks, answer in those words.

## Other App Privacy fields

- Privacy Policy URL: https://etviafidei.com/privacy (live, answered 200 on 2026-12-04; it renders Part 2
  of the Agreement).
- User Privacy Choices URL: https://etviafidei.com/account-deletion (live, 200 on 2026-12-04; names Via
  Fidei, gives the steps for the app and the website, and says what is deleted and what is kept).

## What must be true of the submitted build (checked on branch claude/vf-apps-2026-11-28, 2026-12-05)

| Condition (legal lane's preconditions)                                                                       | State                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. "Near me" rounds to 2 decimals and sends no sign-in header                                                | Met: `src/parish/ParishChooser.tsx` (1.1; `app/(tabs)/parish.tsx` in 1.0) rounds with `Math.round(n * 100) / 100` and calls `/parishes/near` without `auth`, only when Parishes near me is tapped. The app does not use location for the calendar region yet.                                                                                                                      |
| 2. No data-collecting third-party SDK                                                                        | Met: no analytics, crash, advertising or attribution package; no expo-updates.                                                                                                                                                                                                                                                                                                     |
| 3. The device description is the model only                                                                  | Met: `src/api/account.ts` sends `Constants.deviceName`, which is `Build.MODEL` on Android and `UIDevice.name` on iOS; with the deployment target at iOS 16.4 and no user-assigned-device-name entitlement, iOS returns "iPhone" or "iPad". Keep it that way: expo-device's `deviceName` would send the user's own device name on Android.                                          |
| 4. Notifications are local only                                                                              | Met: `enableRemoteNotifications: false`; no push token is sent.                                                                                                                                                                                                                                                                                                                    |
| 5. `PrivacyInfo.xcprivacy` mirrors this table                                                                | Met since ea86fe4b: `app.config.ts` declares Name, Email Address, User ID, Device ID, Customer Support, Other User Content and Other Diagnostic Data (linked), Coarse Location, Search History and Other Usage Data (not linked), all App Functionality, none tracking; 1.1 adds Photos or Videos (linked; M0 commit 1529f851; `__tests__/config.test.ts` holds it to this table). |
| The sign-up age question (month and year of birth, nothing stored) and the Agreement screen are in the build | Met: in the app since 7655463b (`src/components/BirthMonthYear.tsx`, `app/account/sign-up.tsx`); the server's check is live on main (`src/lib/auth/age-gate.ts`).                                                                                                                                                                                                                  |

## Reconciled with docs/legal/store-privacy-answers.md (2026-12-05)

The legal lane's file (main 1728070d) and this file differed in four places, plus the age question that
the legal lane added on 2026-12-04. The right answer in each, from the code:

| Topic                 | Legal lane's file                                                                    | This file                                          | Right answer, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Device ID          | Only "if App Attest key ids or another device-level id are stored server-side"       | Collected, linked                                  | **Collected, linked.** The condition is met: the app sends its random `installId` (kept in the Keychain, `src/api/session.ts`) with every sign-in, sign-up and reset request, and the server keeps a keyed fingerprint of it with the account for 400 days (`src/lib/auth/login-guard.ts`, `KNOWN_DEVICE_TTL_MS`; `src/lib/data/retention.ts`; 31(e)).                                                                                                                                                                                                                                          |
| 2. Search History     | Not collected (search words folded into Other Usage Data)                            | Collected, not linked                              | **Collected, not linked.** Search goes as `GET /api/v1/search?q=…` without the sign-in header (`app/search.tsx`), so the words are in the request's web address and in the host's logs (31(m)); Apple has a type for exactly this. Other Usage Data stays for the page and audio addresses.                                                                                                                                                                                                                                                                                                     |
| 3. Other User Content | Journal, goals, checklists, milestones, favorites, settings                          | Favorites and the settings that follow the account | **1.3: also journals and saved readings.** The app sends favorites (`/me/favorites`), the member's journal entries and saved readings (`/me/journal`, `/me/readings`, user content synced with the account, 1.3) and `PATCH /me/settings` with language, prayer language, theme, pray-along voice and speed, My parish and the calendar's Church (`settingsPatchFor` in `src/sync/account.ts`). Since 845e2cb0 the calendar's Church follows the account too. Goals and milestones exist only on the website; since 1.3 the journals and saved readings are in the apps and follow the account. |
| 4. Photos or Videos   | Only "if the app lets members add a profile photo"                                   | Not collected (1.0); collected, linked (1.1)       | **1.0: not collected** (no photo module). **1.1: collected, linked, App Functionality**: the app sets the profile photo with the system picker, so the legal lane's condition is met.                                                                                                                                                                                                                                                                                                                                                                                                           |
| 5. The age question   | Not collected for Apple (no row); "Personal info: Other info", ephemeral, for Google | (not covered before)                               | **The legal lane's answer.** Month and year of birth are sent once and kept nowhere (see "Sent, but not collected" above).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

The legal lane's file should take answers 1 to 4 for the apps (its rows for the website's journal,
goals and photo do not apply to the app builds). Its own text already has answer 5.
