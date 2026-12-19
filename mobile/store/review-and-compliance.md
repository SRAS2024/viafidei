# Store setup answers: URLs, export compliance, categories, review notes, declarations

Draft of 2026-12-04, updated for **1.5.0** (iOS build 11, Android versionCode 11) on 2026-12-18. 1.5.0 is
the app's first version on the App Store; on Google Play it follows 1.3.0 (6). 1.3.1 and 1.4.0 were never
released on either store, so everything of 1.3.1 and 1.4.0 is new in 1.5.0 too.

## URLs (all answered 200 on 2026-12-18)

| Field                                           | URL                                     | Notes                                                                                                                                 |
| ----------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Support URL (App Store)                         | https://etviafidei.com/support          | The Support form plus support@averentium.com, which Apple's "actual contact information" rule needs.                                  |
| Marketing URL (App Store, optional)             | https://etviafidei.com                  | 1.4's website puts the Google Play link on /download; the App Store link is added there after Apple approves (`src/lib/download.ts`). |
| Privacy Policy URL (both stores)                | https://etviafidei.com/privacy          | The Privacy Policy: Part 2 of the Terms & Conditions (the Via Fidei Agreement).                                                       |
| Terms & Conditions (named in every description) | https://etviafidei.com/terms            | New with 1.4's website; it answers 200 since that went live (checked 2026-12-18). Every description since 1.4 names it.               |
| User Privacy Choices URL (App Store)            | https://etviafidei.com/account-deletion |                                                                                                                                       |
| Delete account URL (Google Play)                | https://etviafidei.com/account-deletion |                                                                                                                                       |
| Website (Google Play contact details)           | https://etviafidei.com                  |                                                                                                                                       |
| Email (Google Play contact details)             | support@averentium.com                  | Shown publicly on Google Play. It is the Agreement's contact address (section 28).                                                    |
| Phone (Google Play, optional)                   | leave empty                             |                                                                                                                                       |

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
- License agreement: Apple's standard EULA. The Terms & Conditions (the Via Fidei Agreement), accepted in
  the app at sign-up, add Averentium's terms; their section 24 already holds the terms Apple requires of a
  custom EULA, so counsel can paste them as a custom EULA instead if preferred.
- Price: Free. No in-app purchases, no subscriptions.
- Availability: every country and region except China mainland (owner's decision: global except where
  the law makes it impossible; Apple requires an ICP filing number there). Apple removes embargoed
  countries itself.
- Apple silicon Macs and Apple Vision Pro: leave availability off until the app has been tried there.
- EU trader status (Digital Services Act) is set once for the developer account that also publishes Help;
  confirm it is current before release.
- Version release: **automatic after approval** (the owner, 2026-12-12: "Auto release: DONE on both stores").
  Google Play's managed publishing is off too, so an approved release goes live at once on both.
- What's New: the listing files hold 1.5's, in every language, for people who come from 1.3.0 (Google Play's
  live version): the sacraments a member records (Holy Orders as deacon, priest or bishop), goals, milestones
  and the prayer streak, the Save button and saved items offline, Pray along in Latin and Greek, and the fixes
  (saved and scheduled prayers open again, reminders clear once prayed, parish websites load more reliably).
  They are Google Play's release notes too, and name no platform. **App Store Connect has no What's New for
  1.5.0**, because it is the app's first version there; the App Store text is kept for the day Apple asks.

## App Review information (App Store Connect)

- Contact first and last name, phone and email: the owner types them (they are not shown publicly).
- Sign-in: **required since 1.2** (the app opens on Log in and Create account; there is no Continue without an
  account). The demo account the owner made on 2026-12-05 (never an agent on etviafidei.com, with a mailbox the
  owner controls) is saved in App Store Connect (App Review Information, "Sign-in required") and in Play Console
  (App access). Delete account in review deletes it, and since 1.2 nothing in the app works without an account,
  so a deleted demo account locks the next review out entirely: **keep a spare demo account** (made the same way,
  never used), and put it in both consoles before each submission if the first one is gone.
- **Before the 1.5 submission, the demo account** (after the website's 1.5 is live; whoever signs in to it is the
  owner, or acts on the owner's yes, never with an account an agent makes on etviafidei.com):
  1. **Sign in on the 1.5.0 (11) build** with the details saved in both consoles, and correct them in both if they
     no longer work. Accept the Terms & Conditions if they are asked, so that the reviewer starts inside the app.
  2. **Prayer language: back to the app's own language** (Profile settings). It is Greek ('el') today, so every
     prayer would open in Greek and Pray along would pray in Greek; the notes say how to choose Latin or Greek.
  3. **My Parish: remove the parish** (one is set today): once a parish is chosen the tab opens its website at
     once, and the search the notes describe is no longer on the page.
  4. **Give it something to show**: a goal in progress, a completed goal, a milestone (it has no active goal
     today).
  5. **Record one or two sacraments** (Baptism, Confirmation), so that Saved › Sacraments and the line under the
     name are not empty. **Never Holy Orders** on it (that is tested on a spare account).
  6. Keep the **spare** account ready, with the same steps.

  A prayer streak needs a prayer on two days in a row and ends at 11:59 PM of the day after the last one, so the
  reviewer may not see one; the notes say when it shows.

- New accounts: 1.4's website has room for 300 a day from one connection and 20,000 a day in the apps together
  (`src/lib/security/rate-limit.ts`, `appRegisterDaily` and `appRegisterSiteDaily`), so no reviewer, and no
  parish on one Wi-Fi, is refused because other people signed up, and the notes say nothing about it. They name
  the one name the server refuses, Test User, because a tester is the one who would type it.
- Privacy policy inside the app (5.1.1(i)): since 1.4 the words Terms & Conditions on Create account open the full
  text in the app, with a link to the Privacy Policy at its top, before any account exists and without the
  browser; after sign-in both are in Profile › Account management, and Support's line opens the Privacy Policy in
  the app too.
- Nothing in the app opens a page of etviafidei.com: every page it has opens in the app (Terms & Conditions,
  Privacy Policy, Support, Sources, Delete account, goals, milestones and journals among them). What leaves the
  app is an official text, a source or its license, a map, a link on the parish's own website, and the email to
  Support. Should an address of etviafidei.com ever come with the content, the app opens it with `app=1`, and the
  website then leaves out its giving links (`asTheAppOpens` in `src/routes/links.ts`; `__tests__/links.test.ts`
  holds the list).
- Risk to tell the owner before submitting: 1.1 kept "Continue without an account" for Guideline 5.1.1(v)
  (DESIGN-1.1.md), and a sign-in wall over content that needs no account is a known rejection reason. 1.4 made
  the case stronger, and 1.5 more so: goals, milestones, the prayer streak and the sacraments a member records
  are in the app and belong to the account. The
  notes below say what the account is for; if Apple still refuses, the answer is a reply in Resolution Center
  (or a way in without an account), the owner's choice.
- The video goes to App Review Information › Attachment: **1.4's video stays for 1.5.0**
  (`viafidei-review-1.4.mp4`, 110 s, attached in App Store Connect as `Via-Fidei-1.4-review.mp4`), because account
  creation and deletion are unchanged in 1.5.0 (the release's decisions). It holds both parts the notes name: the
  owner's recording on an iPhone 17 (TestFlight, 1.3.1 (8)) and the short part from 1.4.0 in the iOS Simulator.
  Nothing on it may call the recording 1.4 or 1.5. If only the recording is attached, put this in place of the
  notes' paragraph "Attached video":

  ```text
  Attached video: an account deleted and made again on an iPhone 17 with TestFlight, recorded on 1.3.1 (8). 1.5.0 has the same steps with three differences: Account management is now a page of its own, the month and year of birth are one scroll wheel, and one I Agree with Terms & Conditions box replaces two.
  ```

- **1.5 notes.** Notes for the reviewer (paste; replace nothing, the credentials go in their own fields). At
  most 4,000 bytes; this text is 3,965. They say what changed in 1.5.0 and the path to a sacrament's page:

```text
Via Fidei is a free Catholic companion: the day's liturgical celebration and Mass readings, more than 1,000 prayers, saints, guides, novenas, a worldwide parish directory, reminders, offline copies and pray-along audio. Four tabs: Explore (the day, with every section in its menu), My Parish (the chosen parish's own website), Saved (prayers with their reminders, readings, saints, sacraments, journals) and Profile (photo, name, sacraments, prayer streak, then Goals, Milestones, Profile settings, Account management, Sources, Log out). Every page is native except the parish's website.

New in 1.5.0: a member can record the sacraments they received: Explore > the menu (three lines) > Sacraments > Sacraments > Baptism > + Baptism (Holy Orders asks Deacon, Priest or Bishop). Optional and private, they show as icons under the name and in Saved > Sacraments; tap one for what the Church teaches. Save replaces Favorite everywhere. Pray along prays in Latin or Greek when chosen on a prayer. Saved items are kept on the device for offline use.

Sign-in is required: the app opens on Log in and Create account. Please use the demo account in the sign-in fields. The free account is what the app is built around: it keeps saved content, sacraments, goals, milestones, journals and settings on all the person's devices and on etviafidei.com, and the prayer streak, saved readings and My Parish on all their devices. If a Terms & Conditions page appears after Log in, check I Agree with Terms & Conditions, then Continue; it is asked once.

Create account is one page: name, email, password, month and year of birth on one scroll wheel (no account under 13; from 13 to 17 a parent or guardian must agree; not stored), then I Agree with Terms & Conditions (tap the words to read them and the Privacy Policy first). Any email address works: the 6-digit code can be entered later or never (Not now). The name Test User is refused. The profile photo uses the system photo picker, so no camera or photo permission is asked.

Delete account (Guideline 5.1.1(v)): Profile > Account management > Delete account. The app asks "Delete your account?", then the password, then deletes the account at once and returns to Log in. Please test it with an account you made, so that the demo account stays. Also on the web: https://etviafidei.com/account-deletion

Attached video: an account deleted and made again on an iPhone 17 with TestFlight, recorded on 1.3.1 (8), then the same steps in 1.4.0 in the iOS Simulator. Account creation and deletion are unchanged in 1.5.0.

Prayer streak: it shows under the name from the second day in a row of prayer, so a new account has none.

My Parish shows only the chosen parish's own website, locked to that site; other sites, giving pages and downloads open in the browser. To see it: My Parish > search Holy Name Cathedral Chicago (or Parishes near me) > open the parish > check Set as my parish. Once one is set, the tab's back button offers to change or remove it.

First entry, after Log in: the app explains, then iOS asks, for approximate location and for notifications (reminders on the device); either can be refused. Location (about 1 km) is used only when the person taps Parishes near me or, in the parish directory, Use my location. No background location.

Background audio (UIBackgroundModes audio): Pray along reads a prayer, novena or Rosary aloud and keeps playing when the screen locks. Try it: Explore > the menu (three lines) > Prayers > Prayers > search for Hail Mary, open it, tap the megaphone (Pray along), then lock the device.

Notifications: reminders are scheduled on the device (Saved > Prayers & Devotions > Add a prayer, or Pray this daily on a prayer's page); a reminder clears once its prayer is prayed. There is no push service.

The app has no ads, no tracking, no purchases and no payments of any kind. Nothing a person writes is shown to other users. Source, license and map links open outside the app.
```

### Expedited review (Apple)

Only a submission that is already with App Review can be expedited: Submit first, then use the form at
https://developer.apple.com/contact/app-store/?topic=expedite (signed in with the developer account). At most
500 characters, and only what is true. Apple's examples are a critical fix and an event the developer is
directly associated with; a first release before Christmas is neither plainly, so Apple may decline it
(https://developer.apple.com/help/app-review/after-submitting-for-review/request-expedited-review). The text
stays true for 1.5.0 (still the first release) if it is submitted by about December 21; the release's decisions
ask for it:

```text
Via Fidei is a free Catholic prayer app, and this is its first release on the App Store. Advent and Christmas are the time when people look for a Catholic prayer companion: the app has each day's Mass readings and the prayers and novenas of the season. The owner asks for it to be available on iPhone and iPad before Christmas, December 25. Thank you for considering it.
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
along, Search, My Parish › Parishes near me and the parish's website, Reminders, sign-in and sign-up (with the
month-and-year wheel, the age question and Terms & Conditions), Goals, Milestones, Profile settings, Account
management, Delete account, and since 1.5 Save, a sacrament page's add control with Holy Orders' three orders,
and Saved › Sacraments with its card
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

- App name: **Via Fidei - The Way of Faith** (was "Via Fidei: Catholic Prayers" until 1.2; changed in Play
  Console on 2026-12-06). Default language: English (United States), en-US. App, not game. Free.
- Category: **Books & Reference**. Tags: add the offered tags that fit (for example religion or prayer).
- Contact details: see URLs above.
- Graphics (made 2026-12-05, `screenshots-plan.md`): icon 512 × 512, 32-bit PNG, the app icon resampled
  (the logo is not changed); feature graphic 1024 × 500, the header's crucifix and VIA FIDEI on the app's
  paper; 8 phone screenshots per language at 1080 × 2400.
- App content:
  - Privacy policy: https://etviafidei.com/privacy
  - App access (since 1.3): "All or some functionality is restricted", with the demo account (the owner types
    the credentials) and the words below. Check what the console says now: 1.1's answer was "Sign-in is
    optional: Profile > Log in.", untrue since 1.2, and the notes do not say that it was replaced.

    ```text
    Sign-in is required: the app opens on Log in. Tap Log in, enter the demo account's email and password, then Log in. If a Terms & Conditions page appears, check I Agree with Terms & Conditions, then Continue. The app then asks for approximate location and notifications; both can be refused. Account deletion: Profile > Account management > Delete account. Please test it with an account you made, so that the demo account stays.
    ```

  - Ads: **No, my app does not contain ads.**
  - Content rating: `age-ratings.md` (answer the questionnaire again for 1.5.0: the sacrament paintings are gone).
  - Target audience: **13-15, 16-17, 18 and over**; not appealing to children.
  - News app: **No.** Government app: **No.** Financial features: **None.** Health features: **None.**
  - Data safety: `play-data-safety.md`. Four answers change from optional to **required**: Name, Email address,
    User IDs, Other info (unsent since 1.4). **1.5 adds one type**: Personal info › Political or religious
    beliefs, collected, not shared, optional, App functionality: the sacraments a member records.
  - Advertising ID: **No** (no AD_ID permission in the release).
  - Foreground service (Media playback, Pray along), exact alarms and account deletion: as the apps lane
    wrote in `mobile/store/google-play.md` (worktree vf-apps, 2026-12-04). Its FGS declaration needs a
    short screen recording of Pray along continuing on the lock screen.
- App signing: Play App Signing. Add both the upload key's SHA-256 (in `lanes/apps.md`) and Play's
  app-signing SHA-256 to https://etviafidei.com/.well-known/assetlinks.json (apps lane note).
- Countries: all available (Google Play does not serve China mainland).
- Full description: the public page was read on 2026-12-11 in all 15 languages. Names and short descriptions
  are the current ones; the **full descriptions are still 1.1's** ("an optional account", untrue since 1.2), and
  1.4's sit unsent in the draft changes. Replace all 15 with 1.5.0's.
- Release notes for 1.5.0 (versionCode 11): `listings/<lang>.md` › Google Play › Release notes, one text per
  language for the 15 locales (es for es-419, es-ES and es-US; fr for fr-FR and fr-CA; pt for pt-BR and pt-PT; tl
  for fil), each at most 500 characters, for people who have 1.3.0. They replace the unsent 1.4.0 (10) release,
  which is never sent (versionCode 10 stays used).
