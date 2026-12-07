# Via Fidei store listings (App Store and Google Play)

Written 2026-12-04 by the apps lane's store-drafts step, finalized 2026-12-05 (listing names, live
counts, privacy answers reconciled with the legal lane, screenshots made). **Nothing here has been
entered in App Store Connect or Play Console, and nothing has been submitted.**

The screenshots themselves are not in the repository (about 1.6 GB): they are in the session notes,
`viafidei-apps/store/screenshots/` (see `screenshots-plan.md` for what each one is and how it was made).

## Files

| File                       | What it holds                                                                                                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listings/<lang>.md`       | Name, subtitle, promotional text, description, keywords, What's New (App Store); title, short and full description, release notes (Google Play); screenshot captions |
| `listings.json`            | The same fields in one machine-readable file, made by the checker. Edit the `.md` files, not this one.                                                               |
| `tools/check_listings.py`  | Checks every limit and house rule, and writes `listings.json`: `python3 -I tools/check_listings.py`                                                                  |
| `app-store-privacy.md`     | App Store Connect › App Privacy, with the build conditions it depends on                                                                                             |
| `play-data-safety.md`      | Google Play › Data safety, including account deletion                                                                                                                |
| `age-ratings.md`           | Apple's age-rating questionnaire, the IARC questionnaire, Play's target audience                                                                                     |
| `review-and-compliance.md` | URLs, export compliance, categories, copyright, review notes, Accessibility Nutrition Labels, Play App content                                                       |
| `screenshots-plan.md`      | What the store pictures show, their sizes and files, the fictional names, the feature graphic and icon, how to make them again                                       |
| `google-play.md`           | The apps lane's Play Console declarations (foreground service, exact alarms, account deletion, icons)                                                                |

## Languages

| Site language | App Store localization            | Google Play language   | File    |
| ------------- | --------------------------------- | ---------------------- | ------- |
| en            | English (U.S.), primary           | en-US, default         | `en.md` |
| es            | Spanish (Mexico), Spanish (Spain) | es-419, es-ES, es-US   | `es.md` |
| fr            | French, French (Canada)           | fr-FR, fr-CA           | `fr.md` |
| it            | Italian                           | it-IT                  | `it.md` |
| de            | German                            | de-DE                  | `de.md` |
| pt            | Portuguese (Brazil), (Portugal)   | pt-BR, pt-PT           | `pt.md` |
| pl            | Polish                            | pl-PL                  | `pl.md` |
| la            | none: English is shown            | none: English is shown | `en.md` |
| tl            | none: English is shown            | fil (Filipino)         | `tl.md` |
| vi            | Vietnamese                        | vi                     | `vi.md` |
| ko            | Korean                            | ko-KR                  | `ko.md` |
| zh            | Chinese (Simplified)              | zh-CN                  | `zh.md` |

Neither store offers Latin; the App Store offers no Filipino or Tagalog (Apple's list of 50
localizations, checked 2026-12-04).

## Names

"Via Fidei" alone is taken on the App Store, so the App Store record (created 2026-12-05) and the
Google Play app are both named **Via Fidei - The Way of Faith** (was "Via Fidei: Catholic Prayers" until 1.2; the owner changed both consoles to these names on 2026-12-06); the
home-screen name stays "Via Fidei". Each other language has "Via Fidei - " and the website's own tagline in that
language (`brand.tagline`), the same on both stores, where it fits the 30 characters; the subtitle names the rest
("Saints, readings & parishes" in English). The checker holds this table (`NAMES`), and the app's Profile shows the
same name in each language (`profilePage.appName`):

| Language | Name (App Store and Google Play) | App Store subtitle            |
| -------- | -------------------------------- | ----------------------------- |
| en       | Via Fidei - The Way of Faith     | Saints, readings & parishes   |
| es       | Via Fidei - El Camino de la Fe   | Santos, lecturas y parroquias |
| fr       | Via Fidei - La Voie de la Foi    | Saints, lectures et paroisses |
| it       | Via Fidei - La Via della Fede    | Santi, letture e parrocchie   |
| de       | Via Fidei - Weg des Glaubens     | Heilige, Lesungen & Pfarreien |
| pt       | Via Fidei - O Caminho da Fé      | Santos, leituras e paróquias  |
| pl       | Via Fidei - Droga Wiary          | Święci, czytania i parafie    |
| vi       | Via Fidei - Đường Đức Tin        | Các thánh, bài đọc và giáo xứ |
| ko       | Via Fidei - 믿음의 길            | 성인, 미사 독서, 본당 찾기    |
| zh       | Via Fidei - 信仰之路             | 圣人、读经与堂区              |
| tl       | Via Fidei - The Way of Faith     | (Google Play only)            |

German uses the short "Weg des Glaubens" (the website's "Der Weg des Glaubens" makes 32 characters). Filipino keeps
the English name: "Via Fidei - Ang Landas ng Pananampalataya" is 41 characters. Latin is on neither store; in the
app, Latin shows "Via Fidei" alone (its tagline is the same two words).

App Store Connect refuses a localized name that another app already uses: check each when entering it, and if one
is refused use the English name, **Via Fidei - The Way of Faith**, for that language (an app may use its own name in
every localization). Never "Via Fidei: Catholic Prayers": the owner replaced that name in 1.2. Keywords that the
subtitles already say were swapped for words the listing lacked (for example "gospel" in English).

## 1.3 texts (staged: enter them only when 1.3 is submitted)

The listings on this branch are 1.3's: the names above (already changed in both consoles on 2026-12-06), the
account required (a free account, created or signed in to on first open, keeps favorites, settings, journals,
saved readings and My Parish on every device), the four tabs (Explore, My Parish, Saved, Profile: Saved holds
Prayers & Devotions, Saved Readings, Saints, Sacraments and Journals; Profile holds only the profile and
Settings) and a What's New / release notes for 1.3 in every language (`### What's New`, and Google Play's
`### Release notes`, same text). The review notes and Play's App access answers for 1.3 are in
`review-and-compliance.md` (demo account, "All or some functionality is restricted"). The screenshot captions
are unchanged; the pictures themselves still show 1.2's tab names until they are retaken.

## Limits checked (all pass: 11 languages, 104 fields, 0 problems, 0 warnings)

App Store: name and subtitle 30 characters, promotional text 170, description 4,000, keywords
100 **bytes** (each keyword longer than two characters), What's New 4,000. Google Play: title 30, short
description 80, full description 4,000, release notes 500. Captions 40. The checker also refuses any
mention of giving (in all 12 languages), price or ranking words in names, subtitles, keywords and
captions, other apps' names, email addresses, text that is not NFC-normalized, a name that is not
"Via Fidei: …", and an App Store name that differs from the language's Google Play title.

## Counts quoted (live numbers)

Read from https://etviafidei.com/api/v1/catalog on **2026-12-05**: prayers **1,028**, saints **3,752**,
novenas 104, guides 103, parishes 271,754. The texts say "more than 1,000 prayers" and (since
2026-12-05) "more than 3,700 saints", in every language and caption. Novena, guide and parish numbers
are deliberately not used. **Re-check before submitting**: if prayers fall to 1,000 or below, or saints
to 3,700 or below (a content review can withdraw entries), change every language and the captions on
the pictures (`screenshots-plan.md`, "Making them again").

## What the texts say, and why

- Only what the build does: prayers, saints, the liturgical calendar and the day's readings, guides,
  novenas, the parish directory, reminders, offline downloads, pray-along audio, search, favorites, a
  free account (needed to use the app since 1.2; 1.1 kept it optional) that can be deleted in the app.
  Free, no ads, no purchases, no tracking.
- **No giving**, anywhere (owner, 2026-11-28 and 2026-12-04). "No purchases" is said; giving is not
  mentioned at all.
- Not claimed, because the build does not have them yet: Liturgy of the Hours texts, Eastern Catholic
  calendars, Mass times.
- Pray-along audio is called a **synthesized** voice (Agreement section 9: not a recording of a person).
- Every description says pages are **written in English** and machine translations are marked
  (docs/api-v1.md §1.2). The Korean one says there is no Korean translation yet.
- Every description says Via Fidei is **not an official publication** of the Holy See or a diocese and
  asks readers to confirm Mass times and local feasts with their parish (Agreement 6, 7).
- Catholic terms come from the app's own dictionaries in each language (for example the Divine Mercy
  Chaplet as the app names it). The translations are the store steps' own work: **a native speaker's
  review of es, fr, it, de, pt, pl, tl, vi, ko and zh is advisable before submission**, names included.

## Privacy answers

`app-store-privacy.md` and `play-data-safety.md` were reconciled on 2026-12-05 with the legal lane's
`docs/legal/store-privacy-answers.md` (main 1728070d), from the code: Device ID, Search History (Apple)
and App interactions (Google) are collected; Photos are not (the app cannot add one); Other User
Content is favorites and the synced settings; the age question is not collected for Apple and is
"Personal info: Other info", ephemeral, for Google. Each file ends with the table of differences and
the reason for each answer. The app's privacy manifest mirrors the Apple answers since ea86fe4b.

## Open items (for the orchestrator or the owner)

1. **Legal lane:** take the four answers in the reconciliation tables into
   `docs/legal/store-privacy-answers.md` (Device ID and Search History for Apple; App interactions and
   the installation fingerprint for Google; Photos and the website-only content out for the apps). Part
   2 of the Agreement names the age question only from its next version (already on the web lane's list).
2. **Names:** confirm in App Store Connect that each localized name is free (fallback above).
3. **Website links opened from the app.** `openExternal` in `mobile/src/routes/links.ts` opens
   etviafidei.com addresses as they are, without `?app=1`, so such a page would show the website's
   giving links. Add `app=1` for etviafidei.com addresses (the website then sets `vf_app` and hides
   them). Apps lane; App Review may follow such a link.
4. **Age rating choice.** Recommended 9+ (`age-ratings.md`); 4+ is possible if the owner decides the
   examinations of conscience and martyrs' lives are not "mature themes".
5. **A doubtful parish:** "Church for All Nations" (church-for-all-nations-new-york) is still listed
   near St. Patrick's Cathedral, New York; public sources describe a former Lutheran (LCMS) congregation
   closed in 2015. The pictures use Chicago (Holy Name Cathedral) instead. Parishes lane to verify. Also
   seen: the Cathedral of Saint Patrick (New York) has no country code, and "Cathedral Basilica of Saint
   Louis" is listed twice near 38.64, -90.26.
6. **iOS VoiceOver pass** of the common tasks before declaring VoiceOver in Accessibility Nutrition
   Labels; Voice Control untested.
7. **/download page** still says the apps are coming soon; give it the store links at launch (web
   lane). The app's Share points to it.
8. **Seen while making the pictures** (the pictures show the app as it is):
   - Web lane: the website's dictionaries lack `nav.saintsTab` (the Saints list's title) and the Log
     out word outside English, so those read in English in every other language; after the fix, run
     `npm run i18n:sync` in `mobile/` and take scene 9 (and 4) again for those languages.
   - Content lane: the Chinese machine translation of the Hail Mary is not the Church's 圣母经 (one
     line repeats); the Chinese pictures show the Latin text chosen instead.
   - Apps lane: on Android the Downloads sizes are too small ("Hail Mary, 7 KB, With audio" where
     iOS says 125 KB for the same item); on an iPad the app still says "this phone" (Reminders,
     Downloads, "Readings saved on this phone"); in English and some other languages the half-width
     Pause / Stop praying-along buttons wrap to three lines on Android.
9. **App Review demo account:** the owner created it and saved its sign-in in App Store Connect (App
   Review Information) and Play Console (App access) on 2026-12-05. Delete account in review deletes it,
   and since 1.2 the app cannot be used without an account: keep a **spare** demo account ready (same
   rules: the owner makes it, never an agent on etviafidei.com) and check before each submission that
   the one in both consoles still signs in.
