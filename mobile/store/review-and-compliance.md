# Store setup answers: URLs, export compliance, categories, review notes, declarations

Draft of 2026-12-04, updated 2026-12-05. Apart from the records and the review sign-in noted below,
nothing has been entered in App Store Connect or Play Console.

## URLs (all answered 200 on 2026-12-04)

| Field                                 | URL                                     | Notes                                                                                                 |
| ------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Support URL (App Store)               | https://etviafidei.com/support          | The Support form plus support@averentium.com, which Apple's "actual contact information" rule needs.  |
| Marketing URL (App Store, optional)   | https://etviafidei.com                  | /download still says the apps are "coming soon": update it with the store links at launch (web lane). |
| Privacy Policy URL (both stores)      | https://etviafidei.com/privacy          | Part 2 of the Via Fidei Agreement.                                                                    |
| User Privacy Choices URL (App Store)  | https://etviafidei.com/account-deletion |                                                                                                       |
| Delete account URL (Google Play)      | https://etviafidei.com/account-deletion |                                                                                                       |
| Website (Google Play contact details) | https://etviafidei.com                  |                                                                                                       |
| Email (Google Play contact details)   | support@averentium.com                  | Shown publicly on Google Play. It is the Agreement's contact address (section 28).                    |
| Phone (Google Play, optional)         | leave empty                             |                                                                                                       |

## Export compliance

- `ITSAppUsesNonExemptEncryption` is `false` in `mobile/app.config.ts`, so App Store Connect does not ask
  for each build.
- If it asks anyway: the app uses only encryption built into iOS (HTTPS through the system's networking,
  the Keychain through expo-secure-store). It contains no encryption of its own; expo-crypto is used for
  random numbers and hashing, which is not encryption for this question. Answer that the app uses no
  non-exempt encryption ("None of the algorithms mentioned above"). No documentation and no French
  declaration are needed.
- Google Play has no encryption form. In Pricing and distribution, tick the US export laws
  acknowledgement.

## App information (App Store Connect)

- Name: **Via Fidei - The Way of Faith** (was "Via Fidei: Catholic Prayers" until 1.2; the owner changed it in App Store Connect and Play Console on 2026-12-06) (the App Store record was created under it on 2026-12-05;
  "Via Fidei" alone is taken). Localized names, subtitles and the rest: `listings/<lang>.md`.
- Bundle ID: com.averentium.viafidei. Primary language: English (U.S.).
- Category: primary **Reference**, secondary **Lifestyle**. (Hallow, a Catholic prayer app, uses
  Reference.)
- Copyright: **2026 Averentium LLC** (Apple adds the symbol).
- Content Rights: **Yes, the app contains third-party content, and Averentium has the rights to use it**:
  public-domain texts (the Douay-Rheims Bible, the Catholic Encyclopedia of 1913, the Roman Martyrology
  of 1916), texts under Creative Commons licences, and OpenStreetMap data under the ODbL, each credited
  on the Sources page (Agreement 11).
- Age rating: `age-ratings.md`. Made for Kids: No.
- License agreement: Apple's standard EULA. The Via Fidei Agreement, accepted in the app at sign-up, adds
  Averentium's terms; its section 24 already holds the terms Apple requires of a custom EULA, so counsel
  can paste it as a custom EULA instead if preferred.
- Price: Free. No in-app purchases, no subscriptions.
- Availability: every country and region except China mainland (owner's decision: global except where
  the law makes it impossible; Apple requires an ICP filing number there). Apple removes embargoed
  countries itself.
- Apple silicon Macs and Apple Vision Pro: leave availability off until the app has been tried there.
- EU trader status (Digital Services Act) is set once for the developer account that also publishes Help;
  confirm it is current before release.
- Version release: release manually after approval, so the day is the owner's choice.
- What's New: the listing files hold 1.3's (the Saved tab with journals and saved readings, Profile for the
  profile and Settings only, search from an icon, entering a cathedral), in every language, for App Store
  Connect's What's New and Google Play's release notes, entered with the 1.3 submission.
- 1.3.1 (the cathedral entering after every sign-in, the menu in two levels): Google Play gets an update note
  for people who have 1.3.0. App Store Connect has no What's New, because 1.3.1 is the app's first App Store
  version. In the notes below, Parishes is under Sacraments and Prayers' list under Prayers.

## App Review information (App Store Connect)

- Contact first and last name, phone and email: the owner types them (they are not shown publicly).
- Sign-in: **required since 1.2** (the app opens on Log in and Create account; there is no Continue without an
  account). The demo account the owner made on 2026-12-05 (never an agent on etviafidei.com, with a mailbox the
  owner controls) is saved in App Store Connect (App Review Information, "Sign-in required") and in Play Console
  (App access). Delete account in review deletes it, and since 1.2 nothing in the app works without an account,
  so a deleted demo account locks the next review out entirely: **keep a spare demo account** (made the same way,
  never used), and put it in both consoles before each submission if the first one is gone.
- Privacy policy inside the app (5.1.1(i)): with the sign-in wall, Support (where 1.1 named it) is reachable only
  after an account exists, so 1.2 adds the website's own privacy line to Create account ("By selecting create
  account, you agree to our privacy policy.", a link that opens https://etviafidei.com/privacy) and makes
  Support's line a link too.
- Risk to tell the owner before submitting: 1.1 kept "Continue without an account" for Guideline 5.1.1(v)
  (DESIGN-1.1.md), and a sign-in wall over content that needs no account is a known rejection reason. The notes
  below say what the account is for; if Apple still refuses, the answer is a reply in Resolution Center (or a way
  in without an account), the owner's choice.
- **1.3 notes (staged: paste them only with the 1.3 submission; while 1.1.0 (4) is in review its notes stay).**
  Notes for the reviewer (paste; replace nothing, the credentials go in their own fields):

```text
Via Fidei is a free Catholic companion: the day's liturgical celebration and Mass readings, more than 1,000 prayers, saints, guides, novenas, a worldwide parish directory with each parish's own website, reminders, offline downloads and pray-along audio. It has four tabs: Explore (the etviafidei.com home page, with every section in its menu), My Parish (the chosen parish's own website), Saved (prayers and devotions with their reminders, saved readings, saints, sacraments and journals) and Profile (the profile and Settings).

Sign-in is required: the app opens on Log in and Create account. Please use the demo account in the sign-in fields. The account is free, with no purchases, and is what the app is built around: it keeps the person's favorites, My Parish and settings (language, appearance, the calendar's Church) the same on this device, their other devices and the website, etviafidei.com, where the same account has its goals and milestones. Journals and saved readings are the member's own content, synced with the account. The Profile tab shows the account's photo, name and email, with Settings below.

First entry: after Log in, the app explains, then asks for approximate location (only used when the person taps Parishes near me) and for notifications (reminders on the device). Refusing either changes nothing else and is never asked again.

Create account: month and year of birth (no account under 13; ages 13 to 17 tick that a parent or guardian agrees; the date is not stored) and acceptance of the Via Fidei Agreement. The privacy policy is linked on the Create account page itself (and on Support), so it can be read before any account exists. A verification email follows; its 6-digit code can be entered at once or later (Not now goes on). The profile photo (Profile tab, tap the photo) uses the system photo picker only: no camera, no photo-library permission.

Delete account (Guideline 5.1.1(v)): Profile tab > Account management > Delete account. The app asks "Delete your account?" and confirms first, then asks for the password, then deletes the account at once and returns to Log in and Create account. Also on the web: https://etviafidei.com/account-deletion

My Parish: the My Parish tab shows only the chosen parish's own website, locked to that site, under the parish's name. Every other site, every giving page, downloads, email and phone links open outside the app, in the browser. To see it: the My Parish tab > Parishes near me (or Explore > the menu (three lines) > Sacraments > Parishes > search) > choose a parish > Set as my parish.

Location: approximate (about 1 km), used only when the person taps Parishes near me, to find nearby parishes. No background location.

Background audio (UIBackgroundModes audio): Pray along reads a prayer, novena or Rosary aloud and keeps playing when the screen locks. Try it: Explore > the menu > Prayers > Prayers > search for Hail Mary (or use the search icon at the top right), open it, choose Pray along, then lock the device.

Notifications: reminders are scheduled on the device (Saved > Prayers & Devotions > Add a prayer, or Pray this daily on a prayer's page). There is no push service.

The app has no ads, no tracking, no purchases and no payments of any kind; a parish's own giving page always opens in the browser, never in the app. Links to official texts, licences and maps open in the device's browser or Maps app.
```

### The parish website (1.1): what the app allows, and the fallback

- The web view loads only the chosen parish's own site: its registrable domain (an exact host on a site
  builder such as Wix, WordPress.com or eCatholic; the site's own path on sites.google.com), https only.
  A parish "website" that is a Facebook, Instagram, YouTube or Linktree page, a URL shortener or a giving
  provider never opens in the app. Rules, tests and the Android patch: `src/parish/web/`,
  `__tests__/parish-policy.test.ts`, `parish-guard.test.ts`, `webview-patch.test.ts`.
- Nothing leaves the app by itself: a link to another site, a giving page (by provider or by its words in
  twelve languages), a download, email and phone open outside only when the person tapped them, with
  "Opens in your browser" said first while VoiceOver or TalkBack runs (Guideline 3.2.2(iv): funds are
  collected outside the app).
- Residual risk, accepted: links inside a third-party frame that navigate only that frame are allowed
  (embeds are what the parish itself placed on its page, such as a livestream or a map); giving frames
  are removed; the page itself never leaves the parish's site.
- Fallback if a reviewer objects: set `PARISH_WEB_IN_APP = false` in `src/parish/web/config.ts`; every
  parish with a website then shows its card with Open website (in the browser), and nothing else
  changes.

## Accessibility Nutrition Labels (App Store Connect, per device)

Declare a feature only when every common task works with it: first launch, Today, a prayer with Pray
along, Search, Parish › Parishes near me and the parish's website, Reminders, sign-in and sign-up (with the age question and the
Agreement), Profile settings, Delete account
(https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels).

| Feature                           | iPhone                                                                                          | iPad                                                                       |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| VoiceOver                         | Yes, after one spoken VoiceOver pass of the common tasks (the iOS trees are dumped and checked) | After the iPad layouts are checked                                         |
| Voice Control                     | Not yet: test first                                                                             | Not yet                                                                    |
| Larger Text                       | Yes: checked at the largest accessibility size, well over 200%                                  | Seen on the Hail Mary at the largest size (store pictures); check the rest |
| Dark Interface                    | Yes                                                                                             | Seen on the Hail Mary (store pictures); check the rest                     |
| Differentiate Without Color Alone | Yes: the liturgical colour is always also said in words                                         | After checking                                                             |
| Sufficient Contrast               | Yes once the theme's contrast check passes for every text and icon colour                       | After checking                                                             |
| Reduced Motion                    | Yes: screen transitions follow Reduce Motion                                                    | After checking                                                             |
| Captions                          | No: pray-along audio has no time-synchronized text                                              | No                                                                         |
| Audio Descriptions                | Not applicable: no video                                                                        | Not applicable                                                             |

Accessibility URL (optional): none exists yet (https://etviafidei.com/accessibility answers 404).

## Google Play Console: store settings and App content

- App name: **Via Fidei - The Way of Faith** (was "Via Fidei: Catholic Prayers" until 1.2; changed in Play Console on 2026-12-06) (the Play app was created under it on 2026-12-05). Default
  language: English (United States), en-US. App, not game. Free.
- Category: **Books & Reference**. Tags: add the offered tags that fit (for example religion or prayer).
- Contact details: see URLs above.
- Graphics (made 2026-12-05, `screenshots-plan.md`): icon 512 × 512, 32-bit PNG, the app icon resampled
  (the logo is not changed); feature graphic 1024 × 500, the header's crucifix and VIA FIDEI on the app's
  paper; 8 phone screenshots per language at 1080 × 2400.
- App content:
  - Privacy policy: https://etviafidei.com/privacy
  - App access (1.3, staged with the 1.3 submission): "All or some functionality is restricted", with the
    demo account and the words "Sign-in is required: the app opens on Log in. Tap Log in, enter the demo
    account's email and password, then Log in." (1.1: "Sign-in is optional: Profile > Log in."; the owner
    types the credentials).
  - Ads: **No, my app does not contain ads.**
  - Content rating: `age-ratings.md`.
  - Target audience: **13-15, 16-17, 18 and over**; not appealing to children.
  - News app: **No.** Government app: **No.** Financial features: **None.** Health features: **None.**
  - Data safety: `play-data-safety.md`.
  - Advertising ID: **No** (no AD_ID permission in the release).
  - Foreground service (Media playback, Pray along), exact alarms and account deletion: as the apps lane
    wrote in `mobile/store/google-play.md` (worktree vf-apps, 2026-12-04). Its FGS declaration needs a
    short screen recording of Pray along continuing on the lock screen.
- App signing: Play App Signing. Add both the upload key's SHA-256 (in `lanes/apps.md`) and Play's
  app-signing SHA-256 to https://etviafidei.com/.well-known/assetlinks.json (apps lane note).
- Countries: all available (Google Play does not serve China mainland).
- Release notes for 1.0.0 (versionCode 1): `listings/<lang>.md` › Google Play › Release notes.
