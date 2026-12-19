# Age ratings: App Store questionnaire and Google Play (IARC) questionnaire

Draft of 2026-12-04, last updated 2026-12-18 for 1.5.0. What the notes say was entered (not read in the
consoles for this update):

- **App Store Connect, 2026-12-05:** 9+ (12+ in Brazil, South Korea and Vietnam), Age Assurance Yes, and the
  newer item "Social Media Disabled for Users Under 13" No. These answers stay for 1.5.0, and **Apple's two new
  descriptors, Shared Location and Dating and Relationships, must be answered (both No) before the 1.5.0
  submission and in any case by 2027-01-12** (see "Apple's new descriptors" below).
- **Google Play, 2026-12-05, for 1.0:** category All Other App Types; online content with text-only references
  to violence; result ESRB Everyone, PEGI 3, USK 6, IARC 3+. The public page said "Everyone" on 2026-12-11.
- **Google Play, 2026-12-12, for 1.4.0 (saved, never sent):** a new questionnaire that answered the sacrament
  paintings truthfully (blood not related to a violent act, small and infrequent: the foot of the Cross; human
  buttocks, rarely, not erotic: the infant at the font), "primarily educational: Yes"; result Brazil L, ESRB
  Everyone 10+, PEGI 3, USK 6, IARC 3+. **Answer it again for 1.5.0** (below): the paintings are gone.

**What 1.5.0 changes for the ratings: the pictures that the answers had to explain are gone, and nothing is
added that raises a rating.** The seven details of Rogier van der Weyden's altarpiece (`assets/sacraments/*`) are
removed from the app. The sacraments a member records show instead as the owner's nine drawn medallions (looked
at one by one on 2026-12-18): a marble font with water, a white dove over a vial of chrism, a gold chalice with
the host, a crucifix with a purple stole, a gold oil jar with an olive sprig, two gold rings with a cross, a red
Book of the Gospels with a red stole, a black clerical shirt and collar, and a purple mozzetta and zucchetto with
a gold crozier. The shirt and the mozzetta are drawn with nobody in them, and no face appears anywhere; the one
human figure is the crucifix's small gold corpus, clothed as on every crucifix, with no wound or blood drawn. Recording sacraments is private to the
account, like milestones, and Save replacing Favorite changes nothing here. So the Apple answers stay as they
are, with their reasons rewritten below, and the IARC answers about blood and nudity go back to a plain No.

**What 1.4.0 changed for the ratings: nothing in the answers.** Goals, milestones and the prayer streak are
private to the account, and there is no new picture, purchase or contact between people. The month and year of
birth is now one field with a scroll wheel, and the age rules are the same. This file said until 1.4 that the
app shows no pictures; since 1.3 it does, so those reasons were corrected.

**Updated 2026-12-05 for 1.1.0** (branch `claude/vf-apps-1.1-s2`): the My Parish tab now shows the chosen
parish's own website inside the app, locked to that site. The answers stay the same (Unrestricted Web
Access: No; web browser: No), but their reasons change, so both are rewritten below, and Google needs the
questionnaire answered again with the 1.1 submission.

## What the content holds, in brief (checked against the live API on 2026-12-04 and 2026-12-18, the pictures on 2026-12-18)

- Mostly text. **Pictures**, all drawn and religious: a drawing of a cathedral through which the app opens (no
  people), and **since 1.5** the nine sacrament medallions described above, shown only for the sacraments a
  member recorded (Saved › Sacraments, and small under the name on Profile). No photos of people, no video.
- Until 1.4 (not in 1.5.0): Saved › Sacraments showed seven details of one altarpiece, The Seven Sacraments by
  Rogier van der Weyden (about 1440), including the foot of the Cross with Christ's nailed feet and a little
  blood, a dying man bare to the chest and an unclothed infant at the font. 1.5.0 has none of them.
- The person's own profile photo (since 1.1), seen only by that person.
- Prayers, readings, guides and novenas, as the Church prays them. The Passion of Christ appears in
  prayers and in the Holy Week readings.
- 3,752 saints, blesseds, Venerables and Servants of God with short lives (the same count on 2026-12-18). Martyrs' deaths are named briefly and without detail
  (for example "fatally stabbed while resisting an assault", Saint Maria Goretti; "martyred on a
  gridiron", Saint Lawrence).
- 1,529 entries of Church history, which include persecutions and wars.
- Examination-of-conscience guides (for adults, married persons, young adults, children). The adult ones
  name sins plainly as questions, without description: adultery, pornography, masturbation,
  contraception, abortion, euthanasia, suicide, abusing alcohol or drugs.
- What a person writes or keeps (journals, goals with their notes and checklists, milestones, saved content,
  the sacraments recorded since 1.5, the days prayed) is private to the account: nobody else sees it.
- No profanity, no humour, no gambling, no contests, no ads, no purchases, no chat, no posts that other
  people see, no open web browser (since 1.1 the My Parish tab shows only the chosen parish's own website,
  locked to it).

## App Store Connect: Age Rating (Apple's current questionnaire)

Apple's items and their definitions:
https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions

### In-App Controls

| Item              | Answer | Why                                                                                                                                                                                                                                                          |
| ----------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Parental Controls | No     | The app has no parental controls.                                                                                                                                                                                                                            |
| Age Assurance     | Yes    | Creating an account asks for the month and year of birth (since 1.4 one field with a scroll wheel): no account under 13; from 13 to 17 the person must check that a parent or guardian agrees; nothing about the age is kept. It does not change the rating. |

### Capabilities

| Item                    | Answer | Why                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unrestricted Web Access | No     | The My Parish tab shows only the website of the parish the person chose, locked to that site's own domain (https), with the site's name and host shown above it. Every other site, every giving page, downloads, email and phone links open outside the app. Social pages never open in the app. There is no address bar and no search. Links to official texts, licences and maps open in the device's own browser or Maps app. |
| User-Generated Content  | No     | Saved content, journals, goals, milestones, the sacraments a member records (1.5), the prayer streak, the profile photo and settings are private to the account. Support requests go only to Via Fidei's support desk.                                                                                                                                                                                                           |
| Social Media            | No     | Nothing is shown to other people.                                                                                                                                                                                                                                                                                                                                                                                                |
| Messaging and Chat      | No     | People cannot write to each other.                                                                                                                                                                                                                                                                                                                                                                                               |
| Shared Location         | No     | No member's location is shared with another person or group. "Parishes near me" and "Use my location" send it rounded (about 1 km), without the sign-in header, only to find nearby parishes, and it is never shown to anyone. See "Apple's new descriptors".                                                                                                                                                                    |
| Advertising             | No     | No ads of any kind.                                                                                                                                                                                                                                                                                                                                                                                                              |

### Mature Themes

| Item                                        | Answer | Why                                                                                                                                                                                                                                           |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profanity or Crude Humor                    | None   |                                                                                                                                                                                                                                               |
| Horror/Fear Themes                          | None   | Prayers about death, judgment and the Last Things are devotional, not written to frighten. No picture shows a deathbed or the dead (since 1.5 the painted deathbed is gone).                                                                  |
| Alcohol, Tobacco, or Drug Use or References | None   | No use is shown or described. The only mentions are a one-line question in an examination of conscience ("Have I abused alcohol or drugs?") and the wine of the Mass. Catholic prayer apps rated 4+ (Hallow, Laudate) answered None here too. |
| Dating and Relationships                    | No     | Nothing in the app lets people meet, contact or write to each other, and there is no companion or chatbot of any kind. Matrimony is a sacrament's page and, since 1.5, a member's private record. See "Apple's new descriptors".              |

### Apple's new descriptors (live 2026-11-16, required by 2027-01-12)

Apple added two items to the questionnaire on 16 November 2026. Every app must answer them by **12 January
2027**, and an update cannot be submitted until they are answered
(https://developer.apple.com/news/?id=yxkh08us; definitions:
https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions, read
2026-12-18). Both are **No** for Via Fidei, and the rating stays 9+ (12+ in Brazil, Korea and Vietnam):

- **Shared Location** (Capabilities): "sharing of real-world location with another person or group", current or
  ongoing, live or in the background, precise or approximate. Via Fidei shares no member's location with anyone.
  "Parishes near me" and "Use my location" send the location, rounded to about 1 km and without the sign-in
  header, only to find the nearest parishes, and it is shown to nobody. My Parish is a parish the member chose,
  not a location, and it is private to the account. There is no map of members, no check-in and no live
  location. **No.** (A Yes would mean A16 in Brazil.)
- **Dating and Relationships** (Mature Themes): "features that enable dating or relationship connections between
  real people and/or a virtual companion that engages a user in sexual or romantic content". Via Fidei has
  neither: members cannot find, contact or write to each other, nothing a member keeps is shown to anyone, and
  there is no companion or chatbot. Matrimony appears only as a sacrament: its page and, since 1.5, a member's own
  private record of having received it, which connects nobody. **None / No.** (A Yes would mean 18+, A18 in
  Brazil.)

Where: App Store Connect › the app › App Information › Age Rating › Edit. Answer both, then read the result page:
it must still say 9+, with 12+ in Brazil, South Korea and Vietnam.

### Medical or Wellness

| Item                             | Answer | Why                                                                                                                   |
| -------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| Medical or Treatment Information | None   | Prayers for the sick and patron saints are not medical guidance; the Agreement says nothing is medical advice (6(d)). |
| Health or Wellness Topics        | None   | The Church's rules for fasting and abstinence are religious observance, not dieting advice.                           |

### Sexuality or Nudity

| Item                              | Answer         | Why                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mature or Suggestive Themes       | **Infrequent** | Apple's definition covers topics named "without being explicit", and lists "real-world crimes" and "war or political strife". The examination-of-conscience guides name sexual sins and abortion; saints' lives and Church history name martyrdom, persecution and war. These are a small part of the content.                                        |
| Sexual Content or Nudity          | None           | Apple's item is "non-explicit depictions of sexual behavior, including brief or partial nudity". Nothing describes or shows sexual behaviour, and since 1.5 no picture shows nudity: the paintings with an unclothed infant at the font and a dying man bare to the chest are gone; the crucifix's small gold corpus is clothed as on every crucifix. |
| Graphic Sexual Content and Nudity | None           |                                                                                                                                                                                                                                                                                                                                                       |

### Violence

| Item                                             | Answer         | Why                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cartoon or Fantasy Violence                      | None           |                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Realistic Violence                               | None           | Apple's item is "aggressive physical conflict or harm involving humans in lifelike situations". No act of violence is shown, and since 1.5 no picture shows a wound or blood (the painted foot of the Cross is gone; the Confession medallion's crucifix has none). Brief written mentions of martyrdom and of the Passion are counted under Mature or Suggestive Themes (real-world crimes), as Wikipedia's app does. |
| Prolonged Graphic or Sadistic Realistic Violence | None           |                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Guns or Other Weapons                            | **Infrequent** | Martyrs' lives and Church history mention swords, arrows and the like (for example a martyr beheaded by the sword).                                                                                                                                                                                                                                                                                                    |

### Chance-Based Activities

| Item               | Answer |
| ------------------ | ------ |
| Gambling           | No     |
| Simulated Gambling | None   |
| Contests           | None   |
| Loot Boxes         | No     |

### Result and recommendation

- These answers give **9+** (Apple lists "infrequent mature or suggestive themes" and "infrequent guns or
  other weapons" at 9+). Made for Kids: **No.**
- Recommended: answer as above. Guideline 2.3.6 asks for honest answers, and an App Reviewer who opens an
  adult examination of conscience would expect the mature-themes answer. 9+ also fits the Agreement:
  Via Fidei is for a general audience and is not directed to children under 13.
- The alternative the owner may prefer is **4+**, which is what Hallow shows on the US App Store and
  Laudate on another storefront (checked 2026-12-04). Wikipedia's app is 9+ for the same two items. Choose it only after deciding
  that the examinations of conscience and the martyrs' lives are not "mature themes".
- Until 1.4 a stricter reading could call the painted foot of the Cross "Realistic Violence: Infrequent", which
  gives **13+**. Since 1.5 that painting is not in the app, so the reading no longer applies.
- The legal lane wrote "the questionnaire answers give the lowest rating". That was before Apple's
  current definitions were checked; this file replaces that note.

## Google Play: content rating (IARC questionnaire)

Play Console › Policy › App content › Content rating. The questionnaire's wording is shown only inside
Play Console, so the answers below are by topic; pick the option that matches each.

- Email for the IARC certificate: the owner's developer email (typed by the owner).
- Category: the one for reference, news or educational apps if offered; otherwise "All other app types".
  Not a game, not social or communication.

| Topic                                                       | Answer | Notes                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Violence (depicted: images, animation, video, gameplay)     | No     | No act of violence is shown, and since 1.5 no picture shows blood or injury (the painting of the foot of the Cross is gone): answer No to blood. If one asks about written references to real violence in an educational, historical or religious context, answer Yes, mild and non-graphic (martyrs' lives, the Passion, history).                                                                     |
| Fear or horror                                              | No     |                                                                                                                                                                                                                                                                                                                                                                                                         |
| Sexuality or nudity (depicted)                              | No     | Since 1.5 no picture shows nudity: answer No to every nudity question (the paintings with the infant at the font and the dying man are gone; the crucifix's small gold corpus is clothed as on every crucifix). If one asks about written references to sexual themes in an educational or religious context, answer Yes, mild (examination-of-conscience questions name sins without describing them). |
| Offensive language, profanity, crude humour                 | No     |                                                                                                                                                                                                                                                                                                                                                                                                         |
| Controlled substances (alcohol, tobacco, drugs)             | No     | Nothing shows or encourages use; one-line moral questions and the wine of the Mass only.                                                                                                                                                                                                                                                                                                                |
| Gambling, simulated gambling, contests                      | No     |                                                                                                                                                                                                                                                                                                                                                                                                         |
| Discrimination or hate                                      | No     | If a question asks about Nazi symbols: No. No picture of 1.5.0 has anything that could be taken for one (the paintings, whose stoles once had hooked crosses, are gone).                                                                                                                                                                                                                                |
| Users can interact or exchange content                      | No     | Support requests go only to Via Fidei's support desk; saved content, journals, goals, milestones, recorded sacraments, the prayer streak and the profile photo are private to the account.                                                                                                                                                                                                              |
| Shares the user's location with other users                 | No     | Location is sent, rounded, only to find nearby parishes, and is shown to nobody.                                                                                                                                                                                                                                                                                                                        |
| Digital purchases                                           | No     | No purchases of any kind.                                                                                                                                                                                                                                                                                                                                                                               |
| Unrestricted internet access, web browser or search engine  | No     | Search covers Via Fidei's own content. The My Parish tab shows only the website of the parish the person chose, locked to that site's own domain (https), with the site's name and host shown above it. Every other site, every giving page, downloads, email and phone links open outside the app. Social pages never open in the app. There is no address bar and no search.                          |
| Primarily informational, educational or religious reference | Yes    | If asked.                                                                                                                                                                                                                                                                                                                                                                                               |

- **1.5.0: answer it again with this submission** (Content rating page › Start new questionnaire; the 1.4.0 one
  that was saved but never sent answered the paintings). Google asks for it with every update whose changes
  "would affect the responses to the questionnaire"
  (https://support.google.com/googleplay/android-developer/answer/9859655). Answer as in the table: blood No,
  nudity No (the paintings are gone), online content with text-only references, primarily educational Yes.
- Expect the rating of 1.0 again (ESRB Everyone, PEGI 3, USK 6, IARC 3+, Brazil L): 1.4's Everyone 10+ came from
  the painting's blood and nudity. Write the result and the certificate ID in the lane notes.
- Answer it again if a later version adds chat, posts that others see, ads, purchases, an in-app browser or
  other pictures.

## Google Play: target audience and content

- Target age groups: **13-15, 16-17, 18 and over** (the legal lane's answer; accounts are 13+ under
  Agreement 4).
- Could the store listing unintentionally appeal to children? **No** (no cartoon characters or child
  themes; the store pictures show the app's plain pages).
- Not in the Designed for Families program.
