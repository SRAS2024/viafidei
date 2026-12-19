# Store screenshots

## 1.5 (2026-12-18): the set to take, from the 1.5.0 (11) build

The 1.4 set was taken from build 9 (masters in `store/screenshots-1.4.0/` in the session notes; their upload copies
were lost). Only English reached the consoles: App Store iPhone and iPad, Google Play phone and both tablets. The
other 14 Play locales still show 1.1's phone and tablet pictures. Nothing was sent. In 1.4's pictures the Hail Mary
(scenes 2 and 10) has the FAVORITE chip and scene 9 is 1.4's Profile. For 1.5 (the release's decisions and map, §7):

- **Retake every picture from the 1.5.0 (11) test build**, in every language, App Store and Google Play, in one
  round, so that every picture shows one build. The English sets already in both consoles are replaced too, and
  Google Play's 1.1 tablet pictures in the 14 other locales are replaced or removed.
- **The captions stay** word for word in every language: they were read again for 1.5, and none names the old
  Favorite (the checker now refuses it in captions too). Caption 9, "Goals, milestones and a prayer streak",
  stays true.
- **Scenes 2 and 10** (the Hail Mary): the Save chip, in each language's words ("Save", "Guardar",
  "Enregistrer", "Salva", "Speichern", "Salvar", "Zapisz", "I-save", "Lưu", "저장", "保存"), where FAVORITE was.
- **Scene 9 is 1.5's Profile**: Emma Dawson's photo and name, her sacraments as a line of medallions under the
  name, the prayer streak, then Goals, Milestones, Profile settings, Account management, **Sources** and Log out.
- The picture accounts get, besides 1.4's state (a streak, goals, a milestone, journals, downloads, reminders),
  saved items and **the sacraments Baptism, First Confession, First Holy Communion and Confirmation**, so that the
  Profile medallions and Saved › Sacraments show. **Never Holy Orders on a picture account**: the Deacon, Priest
  and Bishop choice is tested on a spare account that is never pictured.
- Chinese scenes 2 and 10 showed the Latin Ave Maria while the Chinese text was a machine translation (see below).
  The website has had the Church's Chinese 圣母经 since December 2026, so they are taken with 中文.
- The capture tools may look for ids or labels that 1.5 renamed: grep them for `favorite` and `favourite` before the
  round.
- Upload copies as in 1.4: JPEG RGB without alpha, at most 1.5 MB, named in order; Play's self-explaining copies
  are named `v15-<lang>-phone-<scene>.jpg`.

## 1.4 (2026-12-11): the set to take, from the 1.4.0 (10) build

The last set (`viafidei-apps/store/screenshots-1.3.1/` in the session notes: 300 App Store pictures in ten
languages, 88 Google Play pictures in eleven) was made from 1.3.1 and never uploaded. For 1.4:

- **Captions 1 to 3, 5 to 8 and 10 stay** word for word in every language (French 1 has a curved apostrophe
  now): they were compared with the captions listed for all 388 pictures of the 1.3.1 set (its two manifests).
- **Caption 4 is new** in every language: "More than 3,700 saints and holy people". The list holds blesseds,
  Venerables and Servants of God too, so "more than 3,700 saints" said too much (the numbers are in the README).
- **Scene 9 is the new Profile**: the photo and the name Emma Dawson, the prayer streak under it, then
  Goals, Milestones, Profile settings, Account management and Log out. Its caption is new in every
  language (`listings/<lang>.md`, caption 9). It is an App Store scene, in all ten languages; Google Play
  keeps its eight scenes (1, 2, 3, 4, 6, 7, 8, 10).
- The test account (local server only) needs a real streak: at least two days prayed in a row, because the
  line shows from the second day. A goal in progress and a milestone too, if those pages are pictured.
- Language is now at **Profile › Profile settings › Language**. The capture tools of 1.3.1 look for it on
  the Profile page itself (ids `screen-profile`, `group-language`, `language-row`, `language-sheet`).
- Take the whole set again, so that every picture shows one build. The 1.3.1 pictures that were already
  known to need it are listed in `lanes/v1.3.1-polish.md`, "Pictures to retake".
- In the consoles now, per the notes: App Store Connect has ten English iPhone pictures of 1.1; Google
  Play shows 1.1's phone pictures and 1.1's 7-inch and 10-inch tablet pictures in all 15 languages, whose
  side bar no longer exists. Replace the phone pictures, and replace or remove the tablet ones.

The rest of this file is how the earlier sets were made.

## 1.0 and 1.1 (made 2026-12-05)

Planned 2026-12-04; **made 2026-12-05** from the release build's code (branch
`claude/vf-apps-2026-11-28` at ea86fe4b, which adds the iPad column and one distance unit to the design
pass 6c3f61f4).

**Taken again later on 2026-12-05** (the independent review's fixes, c94a42f4): scenes 3, 6, 7 and 8 in
every language on every device. Scene 3's halves now draw the verb alone (Pause | Stop); scene 6's Near me
note says the hosting provider's logs can keep the rounded position; scene 7 has no Liturgy of the Hours
section (hidden until the website serves the Hours) and says "this device"; scene 8's buttons draw Update
and Remove, and Android's sizes are right (Hail Mary 125 KB, 3.7 MB in all, as on iOS). Google Play's
scene 10 caption names TalkBack ("Made for TalkBack and large text", `listings/<lang>.md` › Google Play
captions); the App Store's keeps VoiceOver. The other scenes are unchanged.

The pictures are not in the repository (about 1.6 GB with the originals). They are in the session notes:
`viafidei-apps/store/screenshots/`, laid out as `<store>/<lang>/<set>-<NN>-<scene>.png`.

## Sets and sizes

| Store and set                | Files (per language)                       | Size                  | Device the app ran on                                         |
| ---------------------------- | ------------------------------------------ | --------------------- | ------------------------------------------------------------- |
| App Store, iPhone 6.9-inch   | `app-store/<lang>/iphone-6.9-NN-*.png`     | 1320 × 2868, portrait | iPhone 17 Pro simulator, iOS 26.5 (the only iPhone allowed)   |
| App Store, iPhone 6.3-inch   | `app-store/<lang>/iphone-6.3-NN-*.png`     | 1206 × 2622, portrait | the same captures                                             |
| App Store, iPad 13-inch      | `app-store/<lang>/ipad-13-NN-*.png`        | 2064 × 2752, portrait | "VF iPad Test" = iPad Pro 13-inch (M5) simulator, iOS 26.5    |
| Google Play, phone           | `google-play/<lang>/phone-NN-*.png`        | 1080 × 2400, portrait | AVD `viafidei-pixel` (Pixel 8, Android 15)                    |
| Google Play, feature graphic | `google-play/feature-graphic-1024x500.png` | 1024 × 500, RGB       | drawn: the header's crucifix and VIA FIDEI on the app's paper |
| Google Play, icon            | `google-play/icon-512.png`                 | 512 × 512, 32-bit     | the app icon (`assets/images/icon.png`), resampled            |
| Uncaptioned originals        | `<store>/<lang>/raw/*.png`                 | the device's own      | the captures the captioned pictures are made from             |

- Both iPhone sizes are made because App Store Connect has asked for either class at different times:
  upload the 6.9-inch set; if App Store Connect asks for the medium Dynamic Island display (6.3-inch)
  instead, upload that set. A set is used for the smaller iPhones too.
- Languages: App Store en, es, fr, it, de, pt, pl, vi, ko, zh (9 scenes each, and 10 for the English
  iPhone; es also for es-MX and es-ES, fr for fr-CA, pt for pt-BR and pt-PT). Google Play the same plus
  tl (Filipino), 8 scenes each.
- All are RGB PNG without transparency (Apple's rule) except the icon, which Play wants as 32-bit PNG
  (fully opaque).

## Scenes

The app's own pages, signed out, with production content read live on 2026-12-05 (Today is Saturday of
the 1st Week of Advent). Each language's set uses the app's own Language setting (then Profile › Language;
since 1.4 Profile › Profile settings › Language).

| #   | Scene                                                                                                                                                                                                                                                                              | Caption (English)                      | Google Play    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------- |
| 1   | Today: the day's celebration, the date, season and rank, "Liturgical colour: Violet" in words, the readings starting                                                                                                                                                               | Each day with the Church               | yes            |
| 2   | A prayer: Hail Mary, the title then the prayer, its English, Latin and Greek choices                                                                                                                                                                                               | More than 1,000 prayers                | yes            |
| 3   | Pray along on "How to Pray the Holy Rosary", playing: Pause \| Stop halves, "Praying along.", speed 1×, female voice                                                                                                                                                               | A voice that prays with you            | yes            |
| 4   | The Saints list: search, filter and the first saints with patronage and feast (3,752 saints live)                                                                                                                                                                                  | More than 3,700 saints and holy people | yes            |
| 5   | The Divine Mercy Novena with Day 1 open (its intention, prayers and its own Pray along)                                                                                                                                                                                            | Novenas, day by day                    | no             |
| 6   | Parish: My parish (Holy Name Cathedral, Chicago), then Near me results with distances in miles                                                                                                                                                                                     | Find a parish near you                 | yes            |
| 7   | Reminders: Daily reading reminder on (8:00 a.m.), the Rosary daily at 8:00 PM, the Divine Mercy Chaplet daily at 3:00 PM                                                                                                                                                           | Reminders when you choose              | yes            |
| 8   | Downloads for offline: four items with their audio and the total; on Android taken in real airplane mode                                                                                                                                                                           | Ready in airplane mode                 | yes            |
| 9   | 1.5: Profile: Emma Dawson's photo and name, her sacraments as a line of medallions, the prayer streak, then Goals, Milestones, Profile settings, Account management, Sources and Log out (1.4: without the medallions and Sources; until 1.3.1: the account and its old sync line) | Goals, milestones and a prayer streak  | no             |
| 10  | The Hail Mary in dark appearance at the largest accessibility text size (iOS AX5, Android font scale 2.0)                                                                                                                                                                          | Made for VoiceOver and large text      | yes (TalkBack) |

Changed from the plan: scene 4 is the Saints list (each saint's own page holds only a short life, so it
said less about 3,700 entries than the list does); scene 6 is in Chicago (see "Location"); the Near me
and novena scenes show the top of their page, so the page's title is in the picture.

- In the 1.0 set, scene 9 was used only for the English iPhone, because the words for Log out were
  missing in the other languages. The dictionaries have them now, so scene 9 is made in all ten.
- Chinese scenes 2 and 10 show the Latin Ave Maria (the reader's tap on 拉丁语): the Chinese machine
  translation of the Hail Mary is not the Church's text (圣母经) and repeats a line. Content lane to
  replace it; then those two can be taken again with 中文.

## Rules kept

- **Never the owner's name**: the only name in any picture is the fictional **Emma Dawson** (scene 9,
  a local test account `emma.dawson@example.com` on a local server). No second person appears.
- No price or promotion in the pictures, no "Download now", no store badges, no device frames.
- Never an account on etviafidei.com: scenes 1 to 8 and 10 are signed out (read-only requests to
  production); scene 9 comes from a development copy of the app (same native code, this JavaScript, its
  dev-only API base set to a local proxy) talking to a LOCAL website on 127.0.0.1 and the local test
  database `viafidei_e2e_20261204_test`, where the test account was created through the app's own
  sign-up and its address marked confirmed so the picture shows no "not yet verified" notice.
- Only what the build does: nothing is mocked; the captions sit above the app, never over it.

## Status bars, location, devices

- iOS: `simctl status_bar … --time 9:41`, full battery (not charging), Wi-Fi and cellular bars; light
  appearance, Large text (default) except scene 10. iPad: Settings › Multitasking & Gestures › Full
  Screen Apps, so no window handle shows; its status bar names the day (Sat Dec 5).
- Android: SystemUI demo mode (clock 09:41, battery 100, Wi-Fi, no mobile, notifications hidden); scene
  8 with airplane mode really on and Wi-Fi hidden; exact alarms allowed; location by the system's test
  providers.
- Location: Holy Name Cathedral, Chicago (41.8960, -87.6278), the app rounding it to 41.90, -87.63.
  New York was dropped because its Near me list still shows "Church for All Nations" (open item in the
  README). Android's approximate location is moved by the system itself, so its distances differ from
  the iPhone's (as on a real phone).

## Captions on the pictures

- Above the app, centred, in a band of 15 to 18% of the height (Google allows up to 20%): Cormorant
  Garamond SemiBold, the app's and website's display face, in its ink (#111111), over the website's
  short rule in its link blue (#1F3A8A). Korean in AppleMyungjo and Chinese in Songti SC Bold (serif
  faces, as Cormorant has no Hangul or Han). One size per set, the largest at which every caption of the
  set fits in two balanced lines.
- The ground is the app's paper a shade deeper (#F4EEE1 to #EAE1CF) with its own grain file; the screen
  below is scaled down whole (never cropped), with the device's rounded corners, a hairline and a soft
  shadow.
- Captions per language are in `listings/<lang>.md` › Screenshot captions, numbered as the scenes.
  Filipino captions are for Google Play only.

## Making them again

The tools are local scripts (session scratchpad `store-shots/`, not in the repository):
`sweep/VFSweep` (an XCUITest bundle that drives the installed app from a plan file: links, taps by
test id, permission alerts, scrolling a test id to a set height, screenshots and the accessibility
tree), `mkplan.py` (iOS plans per device and language), `asweep.py` + `mkplan_android.py` (the same
with adb and uiautomator), `compose.swift` + `mkjobs.py` (captions and sizes), `graphics.swift`
(feature graphic and icon), `dbg-js.sh` + `local/session.sh` (scene 9 only). To re-caption after a
text change, edit `listings/<lang>.md`, then run `mkjobs.py` and `compose.swift` on the originals in
`raw/`.

## Not done

- App previews (videos): none.
- Google Play tablet screenshots (optional): made for 1.1 only.
- iPhone Duo screenshots: not needed until April 2027 (apps built with the iOS 27.1 SDK or later).
