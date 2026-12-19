# Via Fidei store listings (App Store and Google Play)

Written 2026-12-04 by the apps lane's store-drafts step; the texts here are **1.5.0's** (2026-12-18, iOS
build 11, Android versionCode 11). What each store's console holds today is under "What the consoles hold".
Nothing of 1.4.0 or 1.5.0 is submitted: App Store Connect's draft version has 1.4's texts, and Google Play holds
an unsent 1.4.0 (10) draft that is never to be sent (1.5.0 (11) replaces it).

The pictures are not in the repository (1.6 GB): the sets are in the session notes, and 1.5 retakes every one
from the 1.5.0 (11) test build (`screenshots-plan.md`).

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
every localization). Never "Via Fidei: Catholic Prayers": the owner replaced that name in 1.2.

**Keywords go with the name and the subtitle.** App Store search matches those three and the primary category;
Apple's page (https://developer.apple.com/app-store/search/) does not name the description. So the list holds what
the other two do not say, and **whoever changes a name or a subtitle reads the keywords again**. In 1.2 "Catholic"
and "prayer" left the name in every language and nobody put them into the keywords; the checker (`SEARCHED`) now
asks for both.

## 1.5 texts

The listings on this branch are 1.5.0's. Against 1.4's, in every language:

- **Save replaces Favorite** (the owner's decision for 1.5). The account line says the account keeps the
  member's saved content (the app's own words in each language) and sacraments, with the rest as before. The
  checker now refuses the old word in every language, in every field and caption (`RETIRED`).
- **Your sacraments**, a new paragraph after Pray along: a member can record the sacraments received, Holy Orders
  as deacon, priest or bishop; they show under the name and in Saved; recording them is optional and private.
  The Profile line names them too, except in French, German and Filipino, where 4,000 characters do not allow it.
- Pray along: choosing Latin or Greek on a prayer makes the voice pray in it (not in Filipino, for length).
- Reminders: "a reminder clears once you have prayed its prayer" (not in French, German and Filipino, for
  length). It says no more than that, so it stays true if later reminders of the same day keep coming.
- Offline: what a member saves is kept on the device too (not in French and Filipino, for length). The whole
  prayer library kept on Wi-Fi is deliberately not claimed.
- To make room: French says "Via Fidei est gratuite, sans publicité, abonnement, achat intégré ni pistage." and
  "obtenez l’itinéraire"; German "Via Fidei ist kostenlos, ohne Werbung, Abos, In-App-Käufe und Tracking." and
  "gespeicherten Inhalte und Lesungen"; Filipino drops repeated articles in four bullets and shortens the account
  and reminder lines. Nothing they claimed is lost.
- What's New and Google Play's release notes: one text, for a person who has 1.3.0 (Google Play's live version;
  1.4.0 never shipped): the sacraments, goals, milestones and the prayer streak, Save, saved items offline, Pray
  along in Latin and Greek, and the fixes (saved and scheduled prayers open again, reminders clear once prayed,
  parish websites load more reliably). It names no platform, so both stores have the same words. The App Store
  asks for no What's New on an app's first version.
- Names, subtitles, promotional texts, keywords, Google Play's short descriptions and the captions stay.

## 1.4 texts

The listings of 1.4.0, against 1.3's, in every language:

- The Profile line: goals, milestones and a prayer streak, on their own pages. The account line says what the
  free account keeps (goals, milestones, the prayer streak, favorites, journals, saved readings, My Parish and
  settings); the account is required, so nothing says "optional".
- The Explore line says what that page shows: the day's celebration, readings and saints. It said "the website's
  home page", which reads like a website in a frame (App Review's Guideline 4.2); every page of the app is native
  except the parish's website.
- The My Parish line names the parish and its website: the tab finds the parish, then opens its website.
- The Saints paragraph says what the section holds: saints, blesseds and other witnesses to the faith, each with
  a short biography, and the rest where it is known (numbers below). It said "saints and blesseds, each with
  patronage, feast day, dates and a short biography"; about half of them have no patronage.
- The calendar's dates: "from 1970 to 2099", its first and last year, not "any date".
- The last two lines are the Terms & Conditions (https://etviafidei.com/terms) and the Privacy Policy
  (https://etviafidei.com/privacy), with the names the app uses (`LEGAL` in the checker). They replace "Terms and
  privacy: the Via Fidei Agreement".
- What's New and Google Play's release notes: what a person who has 1.3.0 notices. Google Play's says TalkBack,
  the App Store's VoiceOver. The App Store asks for no What's New on an app's first version.
- Picture caption 9, for the new Profile, and caption 4, for what the Saints list holds. The other eight stay.
- The marks of each language's print: “ ” and ’ in English, ’ in French and Italian, “ ” in Portuguese (as the
  app has them), Filipino and Vietnamese, ‘ ’ in Korean, and French's no-break spaces. The checker refuses a
  straight quotation mark or apostrophe, and a plain space where French has a no-break one.
- The App Store's keywords now hold the words for "Catholic" and "prayer" in all ten languages, "evangelio" in
  Spanish, and a word for "day" in Italian, Portuguese and Polish ("vangelo del giorno", "liturgia diária"). For
  them went the word for "parish", which the subtitle has, and: "church" (en), the word for "calendar" (es, fr, it,
  pt, pl), "litúrgico" (es), "Gebetbuch" (de), "tin mừng" (vi). The choice follows the names of the apps that
  Apple's public search gave for ordinary Catholic searches in ten countries on 2026-12-12; there "calendario
  liturgico" mostly found date books and shift planners.
- Names, subtitles, promotional texts (but for an apostrophe and a space in French) and Google Play's short
  descriptions were checked and stay.

**Submit nothing, and enter nothing on Google Play, before the website's 1.5 is live** (`claude/vf-1.5-site`):
both stores release on approval, and 1.5 needs the server's part (the Holy Orders presets the app records, Pray
along's parts and the Latin or Greek offline copies, moved pages, and the /sources page that the Profile's Sources
row opens). Every description ends with https://etviafidei.com/terms (200 on 2026-12-18). The review notes, the
App access words and the expedite request are in `review-and-compliance.md`.

## What the consoles hold

As the session notes recorded them on 2026-12-12 (22:50Z) and the release map read the public pages on
2026-12-18; the consoles were not opened for this file. Read each page again before acting.

| Field                      | Google Play                                                                                                       | App Store Connect (not public yet)                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Names                      | the current ones, in 15 languages                                                                                 | the current ones, in 13 localizations (2026-12-06)                                              |
| Subtitle, short texts      | short descriptions: the current ones                                                                              | the current ones; the promotional texts and keywords are 1.4's, which 1.5 keeps                 |
| Descriptions               | live: **1.1's**; 1.4's 15 are unsent draft changes: replace all 15 with 1.5's                                     | 1.4's in all 13, in the draft version: replace with 1.5's                                       |
| What's new / release notes | live: 1.3's; 1.4's 15 sit in the unsent 1.4.0 (10) release: 1.5's replace them                                    | not asked for on a first version                                                                |
| Pictures                   | en-US: 1.4's from build 9 (phone, 7-inch, 10-inch, 8 each, unsent); the other 14: 1.1's. All are retaken from 1.5 | English iPhone and iPad 13-inch: 10 each from build 9; the other 12 localizations: none. Retake |
| Version                    | 1.3.0 (6) live; 1.4.0 (10) in an unsent draft (never send it; code 10 stays used)                                 | version page 1.4.0 with build 10 chosen; builds up to 10 uploaded; nothing was ever submitted   |
| Privacy answers            | Data safety: four answers "required" (unsent); 1.5 adds Political or religious beliefs (`play-data-safety.md`)    | published 2026-12-12 with 11 types; 1.5 adds Sensitive Info (`app-store-privacy.md`)            |

## Limits checked (all pass: 11 languages, 104 fields, 0 problems, 0 warnings)

App Store: name and subtitle 30 characters, promotional text 170, description 4,000, keywords
100 **bytes** (each keyword longer than two characters), What's New 4,000. Google Play: title 30, short
description 80, full description 4,000, release notes 500. Captions 40. The checker also refuses any
mention of giving (in all 12 languages), price or ranking words in names, subtitles, keywords and
captions, other apps' names, email addresses, text that is not NFC-normalized, a name that is not the
language's own in the table above, and an App Store name that differs from the language's Google Play title.
Since 1.4 it also refuses a straight quotation mark or apostrophe, French punctuation without its no-break
space, a description that does not end with the language's two lines for the Terms & Conditions and the
Privacy Policy, and an App Store name, subtitle and keyword list without the language's words for "Catholic" and
"prayer". It warns of a keyword that the name or the subtitle already has, in the plural too. Since 1.5 it refuses
the retired word for "favorite" of any of the eleven languages, in every field and caption (`RETIRED`).

## Counts quoted (live numbers)

Read from https://etviafidei.com/api/v1/catalog on **2026-12-12**, and again on 2026-12-18 with the same
numbers: prayers **1,028**, saints **3,752**, novenas 104, guides 103, parishes 271,749. The texts say "more than 1,000 prayers" and "more than 3,700 saints,
blesseds and other witnesses to the faith" (caption 4: "saints and holy people", the menu's own name for the
group, or "saints and witnesses of the faith"). Novena, guide and parish numbers are deliberately not used.

**Never "more than 3,700 saints" alone, nor "saints and blesseds".** By their titles, the 3,752 entries of the
Saints section are 2,127 saints, 963 blesseds and 123 Venerables and Servants of God; 539 have no title before
the name (all of 90 opened are saints). That makes at most 3,629 saints and blesseds. Of 36 entries opened, all have a
biography, 17 have no patronage, 2 no dates and 1 no feast day.

**Re-check before submitting**: if prayers fall to 1,000 or below, or saints to 3,700 or below (a content
review can withdraw entries), change every language and the captions on the pictures (`screenshots-plan.md`,
"Making them again").

## What the texts say, and why

- Only what the build does: prayers, saints, the liturgical calendar and the day's readings, guides,
  novenas, the parish directory and the parish's own website, reminders, offline downloads, pray-along audio,
  search, Save (favorites until 1.4), journals, saved readings, goals, milestones and the prayer streak (1.4), the
  sacraments a member records (1.5), and a free account (needed to use the app since 1.2; 1.1 kept it optional)
  that can be deleted in the app. Free, no ads, no purchases, no tracking.
- The sacraments are **optional and private**: the app never asks for them, and a member adds each one on its
  page. The privacy answers declare them (religious beliefs, below).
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
`docs/legal/store-privacy-answers.md` (main 1728070d), from the code, and updated for each version since. Today:
the profile photo is collected (since 1.1); Other User Content is saved content (favorites until 1.4), journals,
saved readings, goals, milestones and the synced settings; the days prayed (the prayer streak, 1.4) are Other Usage
Data for Apple, linked to the account, and App interactions for Google; Device ID and Search History (Apple) are
collected; the age question is not collected for Apple and is "Personal info: Other info", ephemeral, for Google.
**Since 1.5** the sacraments a member records (with the order of Holy Orders) are declared: Sensitive Info
(religious beliefs) for Apple, linked, App Functionality, no tracking; Personal info › Political or religious
beliefs for Google, collected, not shared, optional, App functionality. That makes 12 types for Apple and 13 for
Google, the same in the legal lane's file. Each file ends with the table of the differences there were and the
reason for each answer. The app's privacy manifest (`app.config.ts`) mirrors the Apple answers, and
`config.test.ts` holds the two together: **the manifest still lists 11 types**, and
`NSPrivacyCollectedDataTypeSensitiveInfo` (linked, App Functionality) must join it, with the test's count, in the
app branch before the 1.5.0 (11) build is made.

## Open items (for the orchestrator or the owner)

1. **Names:** confirm in App Store Connect that each localized name is free (fallback above).
2. **Age rating choice.** Recommended 9+ (`age-ratings.md`); 4+ is possible if the owner decides the
   examinations of conscience and martyrs' lives are not "mature themes".
3. **A doubtful parish:** "Church for All Nations" (church-for-all-nations-new-york) is still listed
   near St. Patrick's Cathedral, New York; public sources describe a former Lutheran (LCMS) congregation
   closed in 2015. The pictures use Chicago (Holy Name Cathedral) instead. Parishes lane to verify. Also
   seen: the Cathedral of Saint Patrick (New York) has no country code, and "Cathedral Basilica of Saint
   Louis" is listed twice near 38.64, -90.26.
4. **iOS VoiceOver pass** of the common tasks before declaring VoiceOver in Accessibility Nutrition
   Labels; Voice Control untested.
5. **/download page** still said "coming soon" on 2026-12-11. 1.4's website gives it the Google Play link; the App
   Store link is added after Apple's approval (`src/lib/download.ts`). The app's Share points to it.
6. **Seen while making the pictures** (content lane): the Chinese machine translation of the Hail Mary is not the
   Church's 圣母经 (one line repeats); the Chinese pictures show the Latin text chosen instead.
7. **App Review demo account:** the owner created it and saved its sign-in in App Store Connect (App
   Review Information) and Play Console (App access) on 2026-12-05, then deleted it and made it again in the
   review video of 2026-12-11. Delete account in review deletes it, and since 1.2 the app cannot be used without
   an account: keep a **spare** demo account ready (same rules: the owner makes it, never an agent on
   etviafidei.com), and check before each submission that the one in both consoles still signs in. What to fill it
   with for 1.5 is in `review-and-compliance.md`.
8. **Owner's yes for the privacy answers (1.5):** the new Sensitive Info (Apple) and Political or religious
   beliefs (Google) answers are attestations; publish them with the 1.5 submission, not before.
9. **Apple's new age-rating descriptors** (Shared Location, Dating and Relationships) must be answered before
   2027-01-12 and before any update: both "No" (`age-ratings.md`).
