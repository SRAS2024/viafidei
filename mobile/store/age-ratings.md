# Age ratings: App Store questionnaire and Google Play (IARC) questionnaire

Draft of 2026-12-04, last updated 2026-12-11 for 1.4.0. What the notes say was entered (not read in the
consoles for this update):

- **App Store Connect, 2026-12-05:** 9+ (12+ in Brazil, South Korea and Vietnam), Age Assurance Yes, and the
  newer item "Social Media Disabled for Users Under 13" No. These answers stay for 1.4.0.
- **Google Play, 2026-12-05, for 1.0:** category All Other App Types; online content with text-only references
  to violence; result ESRB Everyone, PEGI 3, USK 6, IARC 3+. The public page said "Everyone" on 2026-12-11.
  No note says the questionnaire was answered again for 1.1 (the parish's website in the app) or for 1.3 (the
  first pictures of people): **answer it again for 1.4.0**, as written below.

**What 1.4.0 changes for the ratings: nothing in the answers.** Goals, milestones and the prayer streak are
private to the account, and there is no new picture, purchase or contact between people. The month and year of
birth is now one field with a scroll wheel, and the age rules are the same. This file said until 1.4 that the
app shows no pictures; since 1.3 it does, so those reasons are corrected here.

**Updated 2026-12-05 for 1.1.0** (branch `claude/vf-apps-1.1-s2`): the My Parish tab now shows the chosen
parish's own website inside the app, locked to that site. The answers stay the same (Unrestricted Web
Access: No; web browser: No), but their reasons change, so both are rewritten below, and Google needs the
questionnaire answered again with the 1.1 submission.

## What the content holds, in brief (checked against the live API on 2026-12-04, the pictures on 2026-12-11)

- Mostly text. **Pictures since 1.3**, all religious art: a drawing of a cathedral through which the app opens
  (no people), and in Saved › Sacraments seven details of one altarpiece, The Seven Sacraments by Rogier van
  der Weyden (about 1440; `assets/sacraments/SOURCES.md`). No photos of people, no video. The seven details
  were looked at one by one for these answers:
  - Eucharist: the foot of the Cross stands in the foreground, with Christ's feet nailed and a little blood.
  - Anointing of the Sick: a dying man in bed, bare to the chest. Baptism: an unclothed infant held over the
    font. The other four show nothing of the kind.
  - The priests' stoles carry plain crosses. The painting has medieval crosses with hooked arms among them, church
    ornament of the time, which a person today can take for swastikas; 1.3.0's pictures still show them. In 1.4.0
    each one is the painter's own plain cross from the same stole (Anointing of the Sick, Baptism, Confirmation,
    Holy Orders; `assets/sacraments/SOURCES.md`). All four were looked at again, close, on 2026-12-12.
- The person's own profile photo (since 1.1), seen only by that person.
- Prayers, readings, guides and novenas, as the Church prays them. The Passion of Christ appears in
  prayers and in the Holy Week readings.
- 3,752 saints, blesseds, Venerables and Servants of God with short lives. Martyrs' deaths are named briefly and without detail
  (for example "fatally stabbed while resisting an assault", Saint Maria Goretti; "martyred on a
  gridiron", Saint Lawrence).
- 1,529 entries of Church history, which include persecutions and wars.
- Examination-of-conscience guides (for adults, married persons, young adults, children). The adult ones
  name sins plainly as questions, without description: adultery, pornography, masturbation,
  contraception, abortion, euthanasia, suicide, abusing alcohol or drugs.
- What a person writes or keeps (journals, goals with their notes and checklists, milestones, favorites, the
  days prayed) is private to the account: nobody else sees it.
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
| User-Generated Content  | No     | Favorites, journals, goals, milestones, the prayer streak, the profile photo and settings are private to the account. Support requests go only to Via Fidei's support desk.                                                                                                                                                                                                                                                      |
| Social Media            | No     | Nothing is shown to other people.                                                                                                                                                                                                                                                                                                                                                                                                |
| Messaging and Chat      | No     | People cannot write to each other.                                                                                                                                                                                                                                                                                                                                                                                               |
| Shared Location         | No     | Location is only sent, rounded, to find nearby parishes. It is never shown to another person.                                                                                                                                                                                                                                                                                                                                    |
| Advertising             | No     | No ads of any kind.                                                                                                                                                                                                                                                                                                                                                                                                              |

### Mature Themes

| Item                                        | Answer | Why                                                                                                                                                                                                                                           |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profanity or Crude Humor                    | None   |                                                                                                                                                                                                                                               |
| Horror/Fear Themes                          | None   | Prayers about death, judgment and the Last Things are devotional, not written to frighten. The painted deathbed (Anointing of the Sick) shows a sacrament, calmly.                                                                            |
| Alcohol, Tobacco, or Drug Use or References | None   | No use is shown or described. The only mentions are a one-line question in an examination of conscience ("Have I abused alcohol or drugs?") and the wine of the Mass. Catholic prayer apps rated 4+ (Hallow, Laudate) answered None here too. |
| Dating and Relationships                    | No     |                                                                                                                                                                                                                                               |

### Medical or Wellness

| Item                             | Answer | Why                                                                                                                   |
| -------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| Medical or Treatment Information | None   | Prayers for the sick and patron saints are not medical guidance; the Agreement says nothing is medical advice (6(d)). |
| Health or Wellness Topics        | None   | The Church's rules for fasting and abstinence are religious observance, not dieting advice.                           |

### Sexuality or Nudity

| Item                              | Answer         | Why                                                                                                                                                                                                                                                                                                            |
| --------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mature or Suggestive Themes       | **Infrequent** | Apple's definition covers topics named "without being explicit", and lists "real-world crimes" and "war or political strife". The examination-of-conscience guides name sexual sins and abortion; saints' lives and Church history name martyrdom, persecution and war. These are a small part of the content. |
| Sexual Content or Nudity          | None           | Apple's item is "non-explicit depictions of sexual behavior, including brief or partial nudity". Nothing describes or shows sexual behaviour. In two details of a sacred painting an infant at the font is unclothed and a dying man is bare to the chest; neither is sexual.                                  |
| Graphic Sexual Content and Nudity | None           |                                                                                                                                                                                                                                                                                                                |

### Violence

| Item                                             | Answer         | Why                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cartoon or Fantasy Violence                      | None           |                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Realistic Violence                               | None           | Apple's item is "aggressive physical conflict or harm involving humans in lifelike situations". No act of violence is shown: the only picture near it is the foot of the Cross with Christ's nailed feet and a little blood, in a detail of a medieval altarpiece. Brief written mentions of martyrdom and of the Passion are counted under Mature or Suggestive Themes (real-world crimes), as Wikipedia's app does. |
| Prolonged Graphic or Sadistic Realistic Violence | None           |                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Guns or Other Weapons                            | **Infrequent** | Martyrs' lives and Church history mention swords, arrows and the like (for example a martyr beheaded by the sword).                                                                                                                                                                                                                                                                                                   |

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
- A stricter reading would call the painted foot of the Cross "Realistic Violence: Infrequent". That gives
  **13+** (Apple's table, read 2026-12-11). Not recommended, because no act of violence is shown, but it is the
  owner's choice, and the answer to give if App Review asks for it.
- The legal lane wrote "the questionnaire answers give the lowest rating". That was before Apple's
  current definitions were checked; this file replaces that note.

## Google Play: content rating (IARC questionnaire)

Play Console › Policy › App content › Content rating. The questionnaire's wording is shown only inside
Play Console, so the answers below are by topic; pick the option that matches each.

- Email for the IARC certificate: the owner's developer email (typed by the owner).
- Category: the one for reference, news or educational apps if offered; otherwise "All other app types".
  Not a game, not social or communication.

| Topic                                                       | Answer | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Violence (depicted: images, animation, video, gameplay)     | No     | No act of violence is shown. Since 1.3 one picture needs a truthful word: a detail of a painting of about 1440 shows the foot of the Cross with Christ's nailed feet and a little blood. If a question asks about blood or injury, answer Yes, mild, in religious art. If one asks about written references to real violence in an educational, historical or religious context, answer Yes, mild and non-graphic (martyrs' lives, the Passion, history). |
| Fear or horror                                              | No     |                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Sexuality or nudity (depicted)                              | No     | If a question asks about any nudity at all: an unclothed infant at the font and a dying man bare to the chest, in details of a sacred painting; not sexual. If one asks about written references to sexual themes in an educational or religious context, answer Yes, mild (examination-of-conscience questions name sins without describing them).                                                                                                       |
| Offensive language, profanity, crude humour                 | No     |                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Controlled substances (alcohol, tobacco, drugs)             | No     | Nothing shows or encourages use; one-line moral questions and the wine of the Mass only.                                                                                                                                                                                                                                                                                                                                                                  |
| Gambling, simulated gambling, contests                      | No     |                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Discrimination or hate                                      | No     | If a question asks about Nazi symbols: No. No picture of 1.4.0 has anything that could be taken for one (see "What the content holds").                                                                                                                                                                                                                                                                                                                   |
| Users can interact or exchange content                      | No     | Support requests go only to Via Fidei's support desk; favorites, journals, goals, milestones, the prayer streak and the profile photo are private to the account.                                                                                                                                                                                                                                                                                         |
| Shares the user's location with other users                 | No     | Location is sent, rounded, only to find nearby parishes.                                                                                                                                                                                                                                                                                                                                                                                                  |
| Digital purchases                                           | No     | No purchases of any kind.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Unrestricted internet access, web browser or search engine  | No     | Search covers Via Fidei's own content. The My Parish tab shows only the website of the parish the person chose, locked to that site's own domain (https), with the site's name and host shown above it. Every other site, every giving page, downloads, email and phone links open outside the app. Social pages never open in the app. There is no address bar and no search.                                                                            |
| Primarily informational, educational or religious reference | Yes    | If asked.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

- Expect the same or nearly the same rating as today (Everyone, PEGI 3, USK 6); the painted foot of the Cross may
  raise it a step in some regions. Save the certificate ID in the lane notes.
- **1.4.0: answer it again with this submission** (Content rating page › Start new questionnaire). Two bases have
  changed since the answers of 1.0: the parish's own website opens in the My Parish tab, locked to it (since 1.1),
  and there are pictures (since 1.3). Google asks for it with every update whose changes "would affect the
  responses to the questionnaire" (https://support.google.com/googleplay/android-developer/answer/9859655).
- Answer it again if a later version adds chat, posts that others see, ads, purchases, an in-app browser or
  other pictures.

## Google Play: target audience and content

- Target age groups: **13-15, 16-17, 18 and over** (the legal lane's answer; accounts are 13+ under
  Agreement 4).
- Could the store listing unintentionally appeal to children? **No** (no cartoon characters or child
  themes; the store pictures show the app's plain pages).
- Not in the Designed for Families program.
