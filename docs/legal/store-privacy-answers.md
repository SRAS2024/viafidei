# Store privacy answers for the Via Fidei apps

These are the answers for Apple's App Privacy section ("nutrition label") in App Store Connect and
Google Play's Data safety form, written to match `docs/legal/via-fidei-agreement.en.md` Part 2
exactly. Answer the stores from the build being submitted: if a conditional row below is not in that
build, leave it out, and if the build collects anything not listed here, change the Agreement first
(new version, section 23) and then these answers.

Definitions that decide the answers:

- Apple: "collect" means sending data off the device so that the developer or its partners can
  reach it for longer than it takes to answer the request in real time. Payment details entered with
  a payment service the developer cannot see are not collected. Data collected through a web view the
  app controls counts.
  (https://developer.apple.com/app-store/app-privacy-details/)
- Google: anything sent off the device is "collected", including through a web view; "ephemeral"
  processing (in memory only, for the request) is still declared but not shown on the listing; data
  handled only by Google Play billing is not declared, but purchase history is; service providers are
  not "sharing". (https://support.google.com/googleplay/android-developer/answer/10787469)

Because the hosting provider's request logs keep request addresses (with the rounded location and
search words) for up to 90 days, location and search are declared as collected (not ephemeral).

## Preconditions in the app build (apps lane)

1. "Near me" and calendar-region requests round latitude and longitude to 2 decimal places before
   sending (Apple's "coarse" is fewer than 3 decimals; about 1.1 km), and do NOT send the
   Authorization header on those public requests. Without both, the location row becomes
   "Precise Location, Linked" and the Agreement's section 31(l) is false.
2. No third-party SDK that collects data: no analytics, crash-reporting, advertising or attribution
   SDKs (expo-updates telemetry off; no Sentry, Firebase Analytics or Crashlytics). If one is added,
   the Agreement changes first.
3. The app sends a device description of the model only (for example "iPhone", "Pixel 9"), never the
   user-assigned device name (which can contain a person's name), for AppSession.deviceName.
4. Notifications are local only (no remote push token is sent). If remote push is added, declare
   "Device ID" and change the Agreement first.
5. `PrivacyInfo.xcprivacy`: NSPrivacyTracking false, no tracking domains, NSPrivacyCollectedDataTypes
   mirroring the Apple table below, and the required-reason API entries the Expo modules declare
   (UserDefaults CA92.1, file timestamp C617.1, system boot time 35F9.1, disk space E174.1, as the
   build's own manifests list them; run `npx expo-doctor` and check the merged manifest in the archive).

## What the server build does (agreement lane, 2026-11-28; checked against the code)

- Agreement records (`AgreementAcceptance`, migration 0187): account id, version, SHA-256 of the
  English text and of the text shown, the languages, the platform (web, ios, android) taken from
  the device session, the app version the app sends (`device.appVersion` at registration,
  `appVersion` on `POST /api/v1/agreement/accept`), the two consents, and an HMAC of the network
  address (key purpose `legal-ip`), never the address. Kept while the account exists and 5 years
  after deletion (purged by the daily retention sweep). This is part of the "User ID" row below
  (agreement records), not a separate data type: the app version is a fact about the acceptance,
  not diagnostics. Apps: send the version string only, nothing else about the device.
- The daily retention sweep (`src/lib/data/retention.ts`, run by the web server every 24 hours)
  deletes error logs after 90 days, security records after 1 year, expired request counters,
  sign-ins and links, and agreement records 5 years after deletion.
- The website's "Near me" now rounds to 2 decimals before calling `/api/parishes/near`; the apps
  must do the same (precondition 1).
- The age question (branch claude/vf-app-readiness-2026-12-05, owner 2026-12-04): sign-up sends the
  month and year of birth (and, for 13 to 17, that a parent or guardian agrees) in the body of
  `POST /api/v1/auth/register`. The server uses them only to answer that request: they are not
  stored with the account or the Agreement record, not logged, and a request body never reaches the
  hosting provider's request logs. Apple: not "collected" (nothing is kept beyond answering the
  request in real time), so no Apple row. Google: sent off the device, so declared as "Personal
  info: Other info", ephemeral (row below).

## Apple App Store: App Privacy

Data used to track you: **None.** ("Do you or your third-party partners use data for tracking
purposes?" **No.**)

### Data linked to you

| Apple data type                    | Collected?                                                                   | Linked | Tracking | Purposes          | What it is                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------- | ------ | -------- | ----------------- | ------------------------------------------------------------------ |
| Contact Info: Name                 | Yes                                                                          | Yes    | No       | App Functionality | Account name; support requests                                     |
| Contact Info: Email Address        | Yes                                                                          | Yes    | No       | App Functionality | Account, sign-in, account emails, support                          |
| User Content: Customer Support     | Yes                                                                          | Yes    | No       | App Functionality | Support requests sent from the app                                 |
| User Content: Other User Content   | Yes                                                                          | Yes    | No       | App Functionality | Journal, goals, checklists, milestones, favorites, settings        |
| User Content: Photos or Videos     | Only if the app lets members add a profile photo                             | Yes    | No       | App Functionality | Profile photo                                                      |
| Identifiers: User ID               | Yes                                                                          | Yes    | No       | App Functionality | Account identifier (sign-in, security, support, agreement records) |
| Identifiers: Device ID             | Only if App Attest key ids or another device-level id are stored server-side | Yes    | No       | App Functionality | Genuine-app check (fraud prevention)                               |
| Diagnostics: Other Diagnostic Data | Yes                                                                          | Yes    | No       | App Functionality | Server error and security records tied to requests from the app    |

### Data not linked to you

| Apple data type              | Collected? | Linked | Tracking | Purposes          | What it is                                                                        |
| ---------------------------- | ---------- | ------ | -------- | ----------------- | --------------------------------------------------------------------------------- |
| Location: Coarse Location    | Yes        | No     | No       | App Functionality | Rounded location sent only for "Near me" and the calendar region (precondition 1) |
| Usage Data: Other Usage Data | Yes        | No     | No       | App Functionality | Search words and request addresses in the hosting provider's request logs         |

Not collected (answer "No" / leave unchecked): Phone Number, Physical Address, Other User Contact
Info, Health, Fitness, Financial Info (payment details are entered with Apple), Precise Location
(given precondition 1), Sensitive Info (see note), Contacts, Emails or Text Messages, Audio Data,
Gameplay Content, Browsing History, Search History (not linked; see Usage Data), Product
Interaction, Advertising Data, Crash Data, Performance Data, Other Data Types.

Note on Sensitive Info: Apple's "Sensitive Info" covers racial or ethnic data, sexual orientation,
pregnancy, disability, religious or philosophical beliefs, and similar. Via Fidei does not ask for
religious belief as a data field; what members save may reveal it, and it is declared as Other User
Content. If App Review asks, answer that saved items and journal entries are user content that may
reveal religious belief, kept only to provide the account, with explicit consent at sign-up.

Other App Store Connect fields:

- Privacy Policy URL: https://etviafidei.com/privacy (renders Part 2; Part 1 and 3 at
  https://etviafidei.com/agreement).
- User Privacy Choices URL: https://etviafidei.com/account-deletion.
- Account deletion: in the app at Profile, then Account management, then Delete account, then
  confirm and type the password (Guideline 5.1.1(v)).
- Sign-in for review: a demo member account (Emma Dawson) whose credentials go in the App Review
  notes field, typed by the owner.
- Age rating: no objectionable content; the questionnaire answers give the lowest rating. Accounts
  are limited to 13+ by the Agreement, which does not change the content rating.

## Google Play: Data safety

Overview answers:

- Does your app collect or share any of the required user data types? **Yes.**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only, HSTS).
- Which of the following methods of account creation does your app support? **Username and password**
  (email and password), and account creation is also possible outside the app (website).
- Do you provide a way for users to request that their data is deleted? **Yes.**
  Delete account URL: https://etviafidei.com/account-deletion
- Data shared with third parties: **None** (Railway and Resend are service providers; Google Play
  billing is not declared; App Attest/Play Integrity checks are Google's and Apple's own processing).
- Committed to the Play Families policy: **No** (not designed for children; target audience 13+).
- Independent security review: **No.**

### Data collected

| Category: type                             | Collected                                        | Shared | Ephemeral | Required or optional                                | Purposes                                                                                                |
| ------------------------------------------ | ------------------------------------------------ | ------ | --------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Location: Approximate location             | Yes                                              | No     | No        | Optional                                            | App functionality                                                                                       |
| Personal info: Name                        | Yes                                              | No     | No        | Optional (only for an account or a support request) | App functionality, Account management                                                                   |
| Personal info: Email address               | Yes                                              | No     | No        | Optional (as above)                                 | App functionality, Account management, Developer communications                                         |
| Personal info: User IDs                    | Yes                                              | No     | No        | Optional (account)                                  | App functionality, Account management, Fraud prevention, security, and compliance                       |
| Personal info: Other info                  | Yes (month and year of birth, at sign-up only)   | No     | Yes       | Optional (only for an account)                      | Account management, Fraud prevention, security, and compliance (the age check; never kept)              |
| Messages: Other in-app messages            | Yes                                              | No     | No        | Optional                                            | App functionality (support requests)                                                                    |
| Photos and videos: Photos                  | Only if the app lets members add a profile photo | No     | No        | Optional                                            | App functionality                                                                                       |
| App activity: In-app search history        | Yes                                              | No     | No        | Optional                                            | App functionality                                                                                       |
| App activity: Other user-generated content | Yes                                              | No     | No        | Optional                                            | App functionality (journal, goals, milestones, favorites)                                               |
| App info and performance: Diagnostics      | Yes                                              | No     | No        | Required                                            | App functionality, Fraud prevention, security, and compliance (server error and security records)       |
| Device or other IDs: Device or other IDs   | Yes                                              | No     | No        | Required                                            | Fraud prevention, security, and compliance (network addresses in request counters and security records) |

Not collected: Precise location, Address, Phone number, Race and ethnicity, Political or religious
beliefs (see the Apple note: not asked as a field; saved items are user-generated content), Sexual
orientation, Payment info, Credit score, Other financial info, Health and fitness, Emails,
SMS or MMS, Videos, Audio files, Music, Other audio, Files and docs, Calendar events, Contacts,
App interactions, Installed apps, Other actions, Web browsing history, Crash logs (none unless a
crash SDK is added), Other app performance data.

Play Console account deletion questions: deletion removes the account and associated data at once;
what is kept and for how long is stated in Agreement sections 37 and 38 (gift records 7 years,
agreement records 5 years after deletion, security records 1 year, logs up to 90 days, backups up to
90 days). The web link reaches the steps without opening the app and names "Via Fidei" as on the
listing (https://support.google.com/googleplay/android-developer/answer/13327111).

Target audience and content: 13-15, 16-17 and 18 and over. Content rating (IARC): no objectionable
content.
