# Store privacy answers for the Via Fidei apps

These are the answers for Apple's App Privacy section ("nutrition label") in App Store Connect and
Google Play's Data safety form, for the apps 1.5.0 (iOS build 11, Android versionCode 11). They match
Part 2 of `docs/legal/via-fidei-agreement.en.md` in the version 1.4 shipped with, 2026-12-12, which 1.5
keeps. Answer the stores from the build being submitted: if the build collects anything not listed here,
change the Agreement first (new version, section 23; `implementation.md` §6) and then these answers.

The apps' own files, `mobile/store/app-store-privacy.md` and `mobile/store/play-data-safety.md`, give
the same answers row by row with the place in the app each comes from, and say what must be true of the
finished build. The two were reconciled on 2026-12-12: this file took the apps' answers for Device ID,
Search History, Photos, Other User Content, Other Usage Data and App interactions, which the code
supports.

**What changes with 1.5 (2026-12-18):**

- **One data type is added in each store: the sacraments a member may record.** Since 1.5 a member can
  record, on each sacrament's page, the sacraments received (and for Holy Orders the order: deacon, priest
  or bishop). They are sent to the account (`POST /api/v1/me/milestones`, tier "sacrament"), kept with it as
  milestones, shown only to that member, and removable one by one and with the account. They are religious
  information about the member, so they are declared as such, optional, with every other answer as it is:
  - **Apple:** Sensitive Info, linked to the user, App Functionality, not used for tracking: 10 linked
    types and the same 2 not linked, 12 in all. The app's privacy manifest (`mobile/app.config.ts`) must list
    it too (`NSPrivacyCollectedDataTypeSensitiveInfo`, linked, not tracking, App Functionality) before the
    build is archived.
  - **Google:** Personal info › Political or religious beliefs: collected, not shared, not ephemeral,
    optional, App functionality: 13 types.
- The Agreement of 2026-12-12 already covers them: section 31(c) names milestones, and the explicit consent
  given at sign-up covers information that may reveal religious beliefs (sections 2, 29 and 36). No new
  Agreement version is needed.
- Save replaced Favorite in the apps. What is kept is the same, so Other User Content (Apple) and Other
  user-generated content (Google) do not change; this file now says "saved content".
- Publishing either answer is an attestation: it waits for the owner's yes and goes with the 1.5.0 (11)
  submission. On Google Play the four 1.4 changes below are still unsent and go with it.

**What changed with 1.4:**

- **Apple: one answer.** Other Usage Data becomes **linked to the user**, because the days a member
  prayed are kept with the account. The 11 data types stay. Publishing it in App Store Connect is an
  attestation: it waits for the owner's yes, and comes before 1.4.0 is submitted.
- **Google: no new data type, and four answers to change.** Name, Email address, User IDs and Other
  info (the age question) were entered as optional while the account was. Since 1.2 nothing in the apps
  works without an account, so each is "Data collection is required (users can't turn off this data
  collection)"; 1.3.0, live today, already needs it. The 12 data types cover the days prayed (App
  interactions), and goals and milestones, which are in the app since 1.4 (Other user-generated
  content).

Definitions that decide the answers:

- Apple: "collect" means sending data off the device so that the developer or its partners can
  reach it for longer than it takes to answer the request in real time. Payment details entered with
  a payment service the developer cannot see are not collected. Data collected through a web view the
  app controls counts.
  (https://developer.apple.com/app-store/app-privacy-details/)
- Google: anything sent off the device is "collected", including through a web view; "ephemeral"
  processing (in memory only, for the request) is still declared but not shown on the listing; service
  providers are not "sharing".
  (https://support.google.com/googleplay/android-developer/answer/10787469)

The hosting provider's request logs keep each request's web address (with the rounded location, the
search words and the page asked for) for up to 90 days, so location, search and page addresses are
declared as collected (not ephemeral).

## Preconditions in the app build

1. "Parishes near me" and "Use my location" round latitude and longitude to 2 decimal places before
   sending (Apple's "coarse" is fewer than 3 decimals; about 1.1 km), and public requests (the nearest
   parishes, search, pages, audio) do NOT send the Authorization header. Without both, the location
   row becomes "Precise Location, Linked" and the Agreement's section 31(l) is false. The apps use no
   location for the calendar.
2. No third-party SDK that collects data: no analytics, crash-reporting, advertising or attribution
   SDKs (no expo-updates, Sentry, Firebase Analytics or Crashlytics). If one is added, the Agreement
   changes first.
3. The app sends a device description of the model only (for example "iPhone", "Pixel 9"), never the
   user-assigned device name (which can contain a person's name), for AppSession.deviceName.
4. Notifications are local only (no remote push token is sent). If remote push is added, the
   Agreement changes first.
5. `PrivacyInfo.xcprivacy`: NSPrivacyTracking false, no tracking domains, NSPrivacyCollectedDataTypes
   mirroring the Apple tables below (10 types linked since 1.5, Sensitive Info among them; 2 not linked),
   and the required-reason API entries (UserDefaults CA92.1; file timestamp C617.1, 0A2A.1 and 3B52.1;
   system boot time 35F9.1; disk space E174.1 and 85F4.1, as `mobile/app.config.ts` lists them; check the
   merged manifest in the archive).
6. The days prayed leave the phone as dates alone (`PATCH /api/v1/me/prayer-days`): never a time, a
   prayer or a time zone.
7. Nothing about giving, and no payment of any kind, is in the apps.

## What the server keeps about the apps (checked against the code)

- **Agreement records** (`AgreementAcceptance`, migration 0187): account id, version, SHA-256 of the
  English text and of the text shown, the languages, the platform (web, ios, android) taken from
  the device session, the app version the app sends (`device.appVersion` at registration,
  `appVersion` on `POST /api/v1/agreement/accept`), both consents (since 1.4 given together by the one
  control, "I Agree with Terms & Conditions"; `implementation.md` §4), and an HMAC of the network
  address (key purpose `legal-ip`), never the address. Kept while the account exists and 5 years
  after deletion (purged by the daily retention sweep). This is part of the "User ID" row below
  (agreement records), not a separate data type: the app version is a fact about the acceptance,
  not diagnostics. Apps: send the version string only, nothing else about the device.
- **The days prayed** (`UserPrayerDay`, migration 0197; since 1.4): one row per member and date, with no
  time, prayer or time zone. Kept while they count toward the current streak and for 60 days after a
  streak ends (the daily sweep), or until the member erases them (Profile, then Profile settings, then
  Erase prayer streak) or deletes the account.
- **The installation's fingerprint** (`KnownSignInDevice`): a keyed fingerprint, never the value, of the
  random identifier the app makes once (`installId`) and sends with sign-in, sign-up and password-reset
  requests, so that a device used before can still sign in while too many wrong passwords hold the
  account. Forgotten 400 days after that device last signed in or reset the password.
- **The daily retention sweep** (`src/lib/data/retention.ts`, run by the web server every 24 hours)
  deletes error logs after 90 days, security records after 1 year, expired request counters,
  sign-ins and links, the days of a prayer streak 60 days after it ended, and agreement records 5 years
  after deletion.
- **The age question** (owner, 2026-12-04): sign-up sends the month and year of birth (and, for 13 to
  17, that a parent or guardian agrees) in the body of `POST /api/v1/auth/register`. The server uses
  them only to answer that request: they are not stored with the account or the Agreement record, not
  logged, and a request body never reaches the hosting provider's request logs. The Privacy Policy
  names it since 2026-12-12 (sections 31(a), 33(a), 40). Apple: not "collected" (nothing is kept beyond
  answering the request in real time), so no Apple row. Google: sent off the device, so declared as
  "Personal info: Other info", ephemeral (row below).

## Apple App Store: App Privacy

Data used to track you: **None.** ("Do you or your third-party partners use data for tracking
purposes?" **No.**) Every row below: collected, not used for tracking, purpose App Functionality only
(Apple's purpose includes security and fraud prevention).

### Data linked to you

| Apple data type                    | What it is                                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info: Name                 | Account name; support requests                                                                                                                                                                                      |
| Contact Info: Email Address        | Account, sign-in, account emails, support                                                                                                                                                                           |
| User Content: Customer Support     | Support requests sent from the app                                                                                                                                                                                  |
| User Content: Other User Content   | Journal, goals, checklists, milestones, saved content (favorites until 1.4), saved readings, and the settings that follow the account                                                                               |
| User Content: Photos or Videos     | The profile photo a member chooses (since 1.1)                                                                                                                                                                      |
| Identifiers: User ID               | Account identifier (sign-in, security, support, agreement records)                                                                                                                                                  |
| Identifiers: Device ID             | The keyed fingerprint of the app installation's random identifier, kept 400 days                                                                                                                                    |
| Diagnostics: Other Diagnostic Data | Server error and security records tied to requests from the app                                                                                                                                                     |
| Usage Data: Other Usage Data       | Since 1.4: the days the member prayed, the date only, kept with the account for the prayer streak. Also the web addresses of public requests in the hosting provider's logs, which on their own would not be linked |
| Sensitive Info                     | Since 1.5: the sacraments the member records, if any (religious information), kept with the account as milestones; optional and private                                                                             |

### Data not linked to you

| Apple data type           | What it is                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| Location: Coarse Location | Rounded location sent only for "Parishes near me" and "Use my location" (precondition 1) |
| Search History            | Search words, used to answer the search, in the hosting provider's request logs (31(m))  |

Not collected (answer "No" / leave unchecked): Phone Number, Physical Address, Other User Contact
Info, Health, Fitness, Payment Info, Credit Info, Other Financial Info, Precise Location (given
precondition 1), Contacts, Emails or Text Messages, Audio Data, Gameplay
Content, Browsing History, Purchases, Product Interaction, Advertising Data, Crash Data, Performance
Data, Environment Scanning, Hands, Head, Other Data Types.

- Payment Info, Other Financial Info and Purchases: the apps take no payments and show no way to give.
- Browsing History: the My Parish tab shows the parish's own website, locked to that site; Via Fidei
  receives nothing from it. What that site collects is the parish's, under its own policy (section 32).
- Product Interaction: Apple's type is for launches, taps, scrolling and what was viewed. Via Fidei
  keeps none of that with an account; a day prayed says only that the member prayed on that date. If App
  Review sees it otherwise, declare Product Interaction too (linked, App Functionality): the Privacy
  Policy already says what is kept.

Note on Sensitive Info: Apple's "Sensitive Info" covers racial or ethnic data, sexual orientation,
pregnancy, disability, religious or philosophical beliefs, and similar. Until 1.4 Via Fidei asked for no
religious information as a data field, and Sensitive Info was not declared. Since 1.5 a member may record the
sacraments received, which is religious information about that member, so Sensitive Info is declared (linked,
App Functionality, optional to give). What members save, and the days they pray, may reveal belief too; they
stay declared as Other User Content and Other Usage Data. If App Review asks, answer that all of these are
kept only to provide the account, with the member's explicit consent, given at sign-up with the one control
"I Agree with Terms & Conditions", whose text says so (sections 2, 29 and 36).

Other App Store Connect fields:

- Privacy Policy URL: https://etviafidei.com/privacy (Part 2 of the Agreement). The Terms & Conditions
  (its opening, Part 1 and Part 3) are at https://etviafidei.com/terms, and the complete text at
  https://etviafidei.com/agreement. In the app, both are pages of their own under Profile, then Account
  management, and before any account exists from the words "Terms & Conditions" on Create account.
- User Privacy Choices URL: https://etviafidei.com/account-deletion.
- Account deletion: in the app at Profile, then Account management, then Delete account, then
  confirm and type the password (Guideline 5.1.1(v)).
- Sign-in for review: the demo member account the owner made, whose email and password the owner types
  in App Review Information's sign-in fields (never in the notes, never in a file). The store pictures'
  fictional Emma Dawson is a local test account and is not the review account.
- Age rating: 9+ (12+ in Brazil, South Korea and Vietnam), with the answers and reasons in
  `mobile/store/age-ratings.md`, which replaces this file's earlier "lowest rating" note. Accounts are
  limited to 13+ by the Agreement, which does not change the content rating.

## Google Play: Data safety

Overview answers:

- Does your app collect or share any of the required user data types? **Yes.**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only, HSTS).
- Which of the following methods of account creation does your app support? **Username and password**
  (email and password), and account creation is also possible outside the app (website).
- Do you provide a way for users to request that their data is deleted? **Yes.**
  Delete account URL: https://etviafidei.com/account-deletion
- Data shared with third parties: **None** (Railway, Resend and Google Workspace are service providers;
  Google Workspace holds only the emails that people write to support@averentium.com themselves, never
  something the app sends; directions open the person's own maps app with the parish's address, which is
  not their data).
- Committed to the Play Families policy: **No** (not designed for children; target audience 13+).
- Independent security review: **No.**

### Data collected

| Category: type                                | Collected                                        | Shared | Ephemeral | Required or optional                                     | Purposes                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------ | ------ | --------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location: Approximate location                | Yes                                              | No     | No        | Optional                                                 | App functionality ("Parishes near me", "Use my location")                                                                                                                    |
| Personal info: Name                           | Yes                                              | No     | No        | Required (an account's; a support request's is optional) | App functionality, Account management                                                                                                                                        |
| Personal info: Email address                  | Yes                                              | No     | No        | Required (as above)                                      | App functionality, Account management, Developer communications                                                                                                              |
| Personal info: User IDs                       | Yes                                              | No     | No        | Required (an account's)                                  | App functionality, Account management, Fraud prevention, security, and compliance                                                                                            |
| Personal info: Other info                     | Yes (month and year of birth, at sign-up only)   | No     | Yes       | Required (once, to make an account)                      | Account management, Fraud prevention, security, and compliance (the age check; never kept)                                                                                   |
| Personal info: Political or religious beliefs | Yes (since 1.5: the sacraments a member records) | No     | No        | Optional                                                 | App functionality (kept with the account as milestones; private; removable)                                                                                                  |
| Messages: Other in-app messages               | Yes                                              | No     | No        | Optional                                                 | App functionality (support requests)                                                                                                                                         |
| Photos and videos: Photos                     | Yes                                              | No     | No        | Optional                                                 | App functionality, Account management (the profile photo)                                                                                                                    |
| App activity: App interactions                | Yes                                              | No     | No        | Required                                                 | App functionality, Fraud prevention, security, and compliance (web addresses in the hosting provider's request logs; since 1.4 the days prayed, the date only)               |
| App activity: In-app search history           | Yes                                              | No     | No        | Optional                                                 | App functionality                                                                                                                                                            |
| App activity: Other user-generated content    | Yes                                              | No     | No        | Optional                                                 | App functionality (journal, goals, checklists, milestones, saved content (favorites until 1.4), saved readings, the settings that follow the account)                        |
| App info and performance: Diagnostics         | Yes                                              | No     | No        | Required                                                 | App functionality, Fraud prevention, security, and compliance (server error and security records)                                                                            |
| Device or other IDs: Device or other IDs      | Yes                                              | No     | No        | Required                                                 | Fraud prevention, security, and compliance, Account management (network addresses in request counters and security records; the app installation's keyed fingerprint, above) |

Not collected: Precise location, Address, Phone number, Race and ethnicity, Sexual orientation (Political or
religious beliefs is collected since 1.5, above; see the Apple note), Payment info, Purchase history, Credit score, Other
financial info, Health and fitness, Emails, SMS or MMS, Videos, Audio files, Music, Other audio, Files
and docs, Calendar events, Contacts, Installed apps, Other actions, Web browsing history, Crash logs
(none unless a crash SDK is added), Other app performance data.

Play Console account deletion questions: deletion removes the account and associated data at once,
the days prayed included; what is kept and for how long is stated in Agreement sections 37 and 38
(agreement records 5 years after deletion, security records 1 year, logs up to 90 days, backups up to
90 days). The web link reaches the steps without opening the app and names "Via Fidei" as on the
listing (https://support.google.com/googleplay/android-developer/answer/13327111). For deleting some
data without the account, the form names https://etviafidei.com/support; in the app each item, and the
days prayed, can be erased by the member.

Target audience and content: 13-15, 16-17 and 18 and over. Content rating (IARC): no objectionable
content.
