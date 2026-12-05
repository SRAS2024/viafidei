# Age ratings: App Store questionnaire and Google Play (IARC) questionnaire

Draft of 2026-12-04. Not entered anywhere yet.

**Updated 2026-12-05 for 1.1.0** (branch `claude/vf-apps-1.1-s2`): the Parish tab now shows the chosen
parish's own website inside the app, locked to that site. The answers stay the same (Unrestricted Web
Access: No; web browser: No), but their reasons change, so both are rewritten below, and Google needs the
questionnaire answered again with the 1.1 submission.

## What the content holds, in brief (checked against the live API on 2026-12-04)

- Text and a small logo only. The app shows no photos, artwork, video or animation of people.
- Prayers, readings, guides and novenas, as the Church prays them. The Passion of Christ appears in
  prayers and in the Holy Week readings.
- 3,752 saints and blesseds with short lives. Martyrs' deaths are named briefly and without detail
  (for example "fatally stabbed while resisting an assault", Saint Maria Goretti; "martyred on a
  gridiron", Saint Lawrence).
- 1,529 entries of Church history, which include persecutions and wars.
- Examination-of-conscience guides (for adults, married persons, young adults, children). The adult ones
  name sins plainly as questions, without description: adultery, pornography, masturbation,
  contraception, abortion, euthanasia, suicide, abusing alcohol or drugs.
- No profanity, no humour, no gambling, no contests, no ads, no purchases, no chat, no posts that other
  people see, no open web browser (1.1: the Parish tab shows only the chosen parish's own website,
  locked to it).

## App Store Connect: Age Rating (Apple's current questionnaire)

Apple's items and their definitions:
https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions

### In-App Controls

| Item              | Answer | Why                                                                                                                                                                                                                                                 |
| ----------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parental Controls | No     | The app has no parental controls.                                                                                                                                                                                                                   |
| Age Assurance     | Yes    | Creating an account asks for month and year of birth: no account under 13; ages 13 to 17 must tick that a parent or guardian agrees; nothing about the age is kept. Answer Yes only if the submitted build has this. It does not change the rating. |

### Capabilities

| Item                    | Answer | Why                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unrestricted Web Access | No     | The Parish tab (1.1) shows only the website of the parish the person chose, locked to that site's own domain (https), with the site's name and host shown above it. Every other site, every giving page, downloads, email and phone links open outside the app. Social pages never open in the app. There is no address bar and no search. Links to official texts, licences and maps open in the device's own browser or Maps app. |
| User-Generated Content  | No     | Favorites and settings are private. Support requests go only to Via Fidei's support desk.                                                                                                                                                                                                                                                                                                                                           |
| Social Media            | No     | Nothing is shown to other people.                                                                                                                                                                                                                                                                                                                                                                                                   |
| Messaging and Chat      | No     | People cannot write to each other.                                                                                                                                                                                                                                                                                                                                                                                                  |
| Shared Location         | No     | Location is only sent, rounded, to find nearby parishes. It is never shown to another person.                                                                                                                                                                                                                                                                                                                                       |
| Advertising             | No     | No ads of any kind.                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Mature Themes

| Item                                        | Answer | Why                                                                                                                                                                                                                                           |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profanity or Crude Humor                    | None   |                                                                                                                                                                                                                                               |
| Horror/Fear Themes                          | None   | Prayers about death, judgment and the Last Things are devotional, not written to frighten.                                                                                                                                                    |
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
| Sexual Content or Nudity          | None           | Text only; nothing describes sexual behaviour. No images.                                                                                                                                                                                                                                                      |
| Graphic Sexual Content and Nudity | None           |                                                                                                                                                                                                                                                                                                                |

### Violence

| Item                                             | Answer         | Why                                                                                                                                                                     |
| ------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cartoon or Fantasy Violence                      | None           |                                                                                                                                                                         |
| Realistic Violence                               | None           | Nothing is depicted. Brief written mentions of martyrdom and of the Passion are counted under Mature or Suggestive Themes (real-world crimes), as Wikipedia's app does. |
| Prolonged Graphic or Sadistic Realistic Violence | None           |                                                                                                                                                                         |
| Guns or Other Weapons                            | **Infrequent** | Martyrs' lives and Church history mention swords, arrows and the like (for example a martyr beheaded by the sword).                                                     |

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
- The legal lane wrote "the questionnaire answers give the lowest rating". That was before Apple's
  current definitions were checked; this file replaces that note.

## Google Play: content rating (IARC questionnaire)

Play Console › Policy › App content › Content rating. The questionnaire's wording is shown only inside
Play Console, so the answers below are by topic; pick the option that matches each.

- Email for the IARC certificate: the owner's developer email (typed by the owner).
- Category: the one for reference, news or educational apps if offered; otherwise "All other app types".
  Not a game, not social or communication.

| Topic                                                       | Answer | Notes                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Violence (depicted: images, animation, video, gameplay)     | No     | Text only. If a question asks about written references to real violence in an educational, historical or religious context, answer Yes, mild and non-graphic (martyrs' lives, the Passion, history).                                                                                                                                                                              |
| Fear or horror                                              | No     |                                                                                                                                                                                                                                                                                                                                                                                   |
| Sexuality or nudity (depicted)                              | No     | If a question asks about written references to sexual themes in an educational or religious context, answer Yes, mild (examination-of-conscience questions name sins without describing them).                                                                                                                                                                                    |
| Offensive language, profanity, crude humour                 | No     |                                                                                                                                                                                                                                                                                                                                                                                   |
| Controlled substances (alcohol, tobacco, drugs)             | No     | Nothing shows or encourages use; one-line moral questions and the wine of the Mass only.                                                                                                                                                                                                                                                                                          |
| Gambling, simulated gambling, contests                      | No     |                                                                                                                                                                                                                                                                                                                                                                                   |
| Discrimination or hate                                      | No     |                                                                                                                                                                                                                                                                                                                                                                                   |
| Users can interact or exchange content                      | No     | Support requests go only to Via Fidei's support desk; favorites are private.                                                                                                                                                                                                                                                                                                      |
| Shares the user's location with other users                 | No     | Location is sent, rounded, only to find nearby parishes.                                                                                                                                                                                                                                                                                                                          |
| Digital purchases                                           | No     | No purchases of any kind.                                                                                                                                                                                                                                                                                                                                                         |
| Unrestricted internet access, web browser or search engine  | No     | Search covers Via Fidei's own content. The Parish tab (1.1) shows only the website of the parish the person chose, locked to that site's own domain (https), with the site's name and host shown above it. Every other site, every giving page, downloads, email and phone links open outside the app. Social pages never open in the app. There is no address bar and no search. |
| Primarily informational, educational or religious reference | Yes    | If asked.                                                                                                                                                                                                                                                                                                                                                                         |

- Expect the lowest or nearly the lowest rating in each region. Save the certificate ID in the lane notes.
- Answer the questionnaire again if a later version adds chat, posts that others see, ads, purchases, an
  in-app browser or images (Google requires a new questionnaire when the answers change).
- **1.1: answer it again with the 1.1 submission.** The web-browser answer stays No, but its basis
  changed (the parish's own website in the Parish tab, locked to it), and Google asks for a new
  questionnaire when that happens. Give the reason in the row above.

## Google Play: target audience and content

- Target age groups: **13-15, 16-17, 18 and over** (the legal lane's answer; accounts are 13+ under
  Agreement 4).
- Could the store listing unintentionally appeal to children? **No** (no cartoon characters or child
  themes; the screenshots show the app's plain pages).
- Not in the Designed for Families program.
