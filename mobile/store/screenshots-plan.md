# Store screenshots

Planned 2026-12-04; **made 2026-12-05** from the release build's code (branch
`claude/vf-apps-2026-11-28` at ea86fe4b, which adds the iPad column and one distance unit to the design
pass 6c3f61f4). Nothing has been uploaded to either store.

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
the 1st Week of Advent). Each language's set uses the app's own Language setting (Profile › Language).

| #   | Scene                                                                                                                    | Caption (English)                 | Google Play    |
| --- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | -------------- |
| 1   | Today: the day's celebration, the date, season and rank, "Liturgical colour: Violet" in words, the readings starting     | Each day with the Church          | yes            |
| 2   | A prayer: Hail Mary, the title then the prayer, its English, Latin and Greek choices                                     | More than 1,000 prayers           | yes            |
| 3   | Pray along on "How to Pray the Holy Rosary", playing: Pause \| Stop halves, "Praying along.", speed 1×, female voice     | A voice that prays with you       | yes            |
| 4   | The Saints list: search, filter and the first saints with patronage and feast (3,752 saints live)                        | More than 3,700 saints            | yes            |
| 5   | The Divine Mercy Novena with Day 1 open (its intention, prayers and its own Pray along)                                  | Novenas, day by day               | no             |
| 6   | Parish: My parish (Holy Name Cathedral, Chicago), then Near me results with distances in miles                           | Find a parish near you            | yes            |
| 7   | Reminders: Daily reading reminder on (8:00 a.m.), the Rosary daily at 8:00 PM, the Divine Mercy Chaplet daily at 3:00 PM | Reminders when you choose         | yes            |
| 8   | Downloads for offline: four items with their audio and the total; on Android taken in real airplane mode                 | Ready in airplane mode            | yes            |
| 9   | Account: "Signed in as Emma Dawson" and the note that favorites, settings and My parish follow the account               | Your favorites on every device    | no             |
| 10  | The Hail Mary in dark appearance at the largest accessibility text size (iOS AX5, Android font scale 2.0)                | Made for VoiceOver and large text | yes (TalkBack) |

Changed from the plan: scene 4 is the Saints list (each saint's own page holds only a short life, so it
said less about 3,700 saints than the list does); scene 6 is in Chicago (see "Location"); the Near me
and novena scenes show the top of their page, so the page's title is in the picture.

- Scene 9 is used only for the English iPhone. In the other languages its Log out button is still
  English (the website's dictionaries lack the word; the app shows the website's own words), and a
  picture should not mix languages; on the iPad the short page leaves most of the screen empty. The
  captures of all ten languages are in `raw/` for when the dictionaries have the word.
- Chinese scenes 2 and 10 show the Latin Ave Maria (the reader's tap on 拉丁语): the Chinese machine
  translation of the Hail Mary is not the Church's text (圣母经) and repeats a line. Content lane to
  replace it; then those two can be taken again with 中文.
- Known in every language but English: the Saints list's title reads "Saints" (the website's
  dictionaries have `nav.saintsTab` only in English).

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

- App previews (videos): none for 1.0.
- Google Play tablet screenshots (optional): not made.
- iPhone Duo screenshots: not needed until April 2027 (apps built with the iOS 27.1 SDK or later).
