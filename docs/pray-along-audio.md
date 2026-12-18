# Pray along: the audio that prays a prayer aloud

A small megaphone button on prayer pages (litanies included), on each novena day (beside
the day's title once it is open), on the Rosary's mysteries (top right, following the set
shown) and on prayer guides. Pressing it prays the prayer aloud: the Sign of the Cross,
the prayer prayed in full, the Sign of the Cross. Nothing plays until it is pressed.

## What it says

`src/lib/pray-along` builds the words, from the same published records and in the same
reader's language as the page (never from words a request supplies):

- `speech-text.ts` reads a prayer with the page's own parser (`parsePrayerText`): spoken,
  versicle and response lines are said without their markers; headings, notes, citations
  ("(St Thomas of Villanova)", "(Lk 1:28)"), name placeholders ("N.") and printed crosses
  are left out. An instruction that names prayers is prayed, not read: "Our Father, Hail
  Mary, Glory Be." prays those three, "Ave Maria." or "Ave." at the end of a petition
  prays a Hail Mary, "three Hail Marys" three of them, and "(Thrice.)" says its line three
  times. A translated text keeps its English line for line, so each line is judged by its
  English and said in the reader's words; a line not translated yet is said in English.
- `script.ts` assembles a press: `prayerScript`, `novenaDayScript` (a day that only says
  how to pray the Divine Mercy chaplet prays the chaplet), `rosaryScript` (the Rosary as
  the site's guide prays it: Creed, Our Father, three Hail Marys, Glory Be, five announced
  decades with the Fatima Prayer, the Hail, Holy Queen with its versicle, the closing
  prayer), `planScript` (a guide's checked plan, `guide-plans.json`) and `sequenceScript`.
  A prayer said many times in a row rotates three recordings, so a decade does not echo.
- `sign-of-the-cross.ts` and `rosary-texts.ts` hold the words the audio adds itself, in
  each language's official form, checked against the Holy See's Compendium, Vatican News,
  Rosarium Virginis Mariae and the bishops' conferences (Korean: CBCK; Chinese: 信德;
  Vietnamese: Mân Côi; Greek: ΙΣΚΙΕ).

Language: the language the page shows the prayer in; the Latin or Greek the reader
chose on the prayer-language chips when the prayer has it; Latin wherever a reader of the
Latin site has not chosen otherwise. One press never mixes languages except a line the
translator has not reached yet, and a line of Latin an English text quotes (Newman's O
Antiphons), which the Latin voice says (`speech-text.ts` isLatinLine: six words or more,
no English word, Latin's small words a fifth of them); Latin loses the older books' grave
and circumflex ("umbrâ", "à"), which the engine would read as stress.

Voice: a member's choice under Settings → Audio (female or male, `Profile.audioVoice`);
signed-out visitors and members who never chose hear the female voice.

Speed: while a prayer is under way, a button right of Stop steps 1x → 1.25x → 1.5x → 1x
(the pitch is kept). The browser remembers the last speed (`localStorage`); a signed-in
member's is also kept in their account (`Profile.audioRate`, migration 0088), so it is
the same on every browser they sign in on: each playlist carries it, and a member's new
choice is saved to the account a moment after their last click
(`src/components/pray-along/rate-store.ts`).

## Where the audio comes from

The web server never runs a model. Every clip is identified by a hash of the voice, the
language and the exact words (`voices.ts`), stored in `PrayerAudioClip` (migration 0087)
and served by `/api/pray-along/clip/<key>?v=<version>` (byte ranges for Safari). The version
is the row's `updatedAt` (`store.ts` clipVersion), which the engine moves each time it writes
the audio: a clip made again keeps its key but gets a new URL, which every browser fetches
afresh, while an unchanged clip stays cached for good.

1. A press asks `/api/pray-along` for the playlist. Clips not made yet are filed
   `pending` with the time of the request and their place in the prayer.
2. The voice engine (`voice-engine/`, on the worker host, like the content translator)
   makes listeners' clips first, newest request first, then the planned ones by
   priority. It checks every take with a speech recogniser against the words, keeps the
   best of several, and stores AAC audio.
3. The player waits for a clip being made (with silence playing, so a locked phone keeps
   going) and asks again every few seconds, for up to two minutes of waiting (time paused
   does not count), then says the audio is not ready yet.
4. A line the listener's voice has failed for good is said in the other voice, so the
   prayer is still prayed in full: that clip plays if it is made, and is filed for the
   engine to make first, at the failed line's place, if it is not. The failed clip
   itself gets one more attempt when a listener asks for it a day or more after it
   failed (`store.ts` RENEW_FAILED_AFTER_MS), so a fix to the engine reaches it without
   anyone resetting it, and a clip that can never pass costs one attempt a day at most
   (a claim's seeds come from its key and attempt number alone, so without an engine
   change more attempts would only repeat failed takes). While a failed line is being
   made again (that attempt, or a retry after a failed take), the other voice's clip
   plays if it is made; if not, the player waits for the retry, as for any clip being
   made.
5. A line neither voice can say is marked `missing` in the playlist (nothing of why
   leaves the server). The player then plays none of the prayer and says at once "This
   prayer cannot be prayed aloud, because part of its audio could not be made.", or, if
   that is learnt while waiting, stops there with the same words: never a partial prayer,
   never two silent minutes ending in "not ready yet".

`npm run voice:plan` files every clip the site will need so the engine makes them before
anyone presses play (the Sign of the Cross and the Rosary's prayers first, then prayers in
display order, novena days, guides; English, then Latin and Greek, then translated pages;
every language's female voice, which every visitor hears unless a member chose the male
one, before the male voice).

## Running the engine on the Mac

```bash
bash voice-engine/setup.sh                 # once: the engine's own Python environment
npm run voice:status                       # what is made, by language
npm run voice:plan                         # file every clip the site needs
npm run voice                              # make clips (Ctrl-C stops it)
bash scripts/voice/install-launch-agent.sh            # keep it running at login
bash scripts/voice/install-launch-agent.sh --remove   # stop it for good
```

`scripts/voice/launch.sh` reads the production database address from the linked Railway
project into memory only (as the Admin Worker launcher does) and refuses a local database
unless `VIAFIDEI_ALLOW_LOCAL_DB=1`. Logs: `~/Library/Logs/ViaFidei/voice-engine.log`.

Once it has nothing left to make, the engine runs the planner again by itself once a day,
so prayers published and pages translated since are made before anyone presses play. The
planner reads the translations the pages have and never asks the translator for more.
The engine runs it with `--if-changed`: when no code, voice, prayer, novena, guide or
finished translation has changed since the last full plan, it logs "nothing changed since
…; skipped" and stops. A full plan still runs at least once a week, and a full plan that
filed everything without an error records itself in `.cache/pray-along-plan/last.json`
(git-ignored; `scripts/voice/plan-fingerprint.ts`). A clip a listener asks for never waits
for a plan.

"A day" is measured on the wall clock: the Mac's monotonic clock stands still while the
Mac sleeps, and with it a daily plan ran once in five days (2026-12-13 to 2026-12-18). A
plan that fails, usually because the Wi-Fi dropped the database mid-run, is tried again an
hour later; what it filed before failing stays filed.

## Voices

`src/lib/pray-along/voices.json` names the open model and voice that speak each language
for each of the two voices; the engine's README lists each model's licence and how each
voice was made. Changing a voice there re-keys that language's clips, so the engine makes
them again. All models are open and commercially licensed, run locally, and no voice
imitates a real person.

Latin is read by Kokoro from the engine's own Ecclesiastical-Latin phonemes. Kokoro garbles a
word said on its own, so a short Latin line ("Amen.", "Oremus.") is said inside a carrier
sentence ("Pater noster, qui es in caelis.") and cut back out (the engine's README, Latin).
The female Latin voice also trims the early voicing Kokoro puts before a first vowel, which
was heard as an extra vowel ("Aura pro nobis"). In every language, a clip of one to three
syllables is allowed a drawn-out last syllable in the quality check's pace test. A word a
prayer says three times running ("Ave, Ave, Ave", "Holy, holy, holy") must be heard as many
times, however small the error rate: one Ave dropped from a verse used to pass. A copy
counts when the recogniser wrote a word for it (also spelled otherwise, "Jesús" for "Jesu",
or joined to the next word), never for letters alone: two drawn-out Aves heard as "Eveveve,
eveve" are two. A clip none of whose takes is right (its words wrong, or failed outright, e.g. far too slow; Qwen3-TTS and VoxCPM2
voices: words dropped or garbled, as in the refrain "Ave, Ave, Ave, Maria!", or a little
off, as a litany missing a sentence) is said again a sentence at a time, a sentence whose
takes all failed borrowing a good take of another with the very same words (the refrain's
two halves), and that is kept if it judges better, no sentence failed its own check and,
when a whole take was usable already, its words are better. When every sentence passed on its own, the joined clip's words count as heard,
since the recogniser collapses a litany's repeated lines on a whole clip. An engine change never reaches
clips already made (their keys do not change): reset those rows by hand, as the engine's
README describes under the worker. A failed one gets one more attempt by itself a day after
it failed, when a listener asks for it (above); reset it by hand only to retry it sooner.
Once made again, a clip's
new audio reaches every listener from their next press, since each playlist names its version.

## How the player behaves (`src/components/pray-along/player.ts`)

- **One prayer at a time.** Every button shares one player, so starting a prayer stops
  the one praying on the page; a prayer started in another tab of the site pauses this
  tab's (a `BroadcastChannel`), whose button then offers to resume where it was.
- **The audio follows the page's language.** Changing the Latin / Greek chips while a
  prayer is under way asks for the playlist in that language and goes on in it at the
  start of the part it was saying: each clip names its part of the prayer (`script.ts`
  marks one at each saying of a prayer the page prays, each Rosary announcement and
  bead, each quoted line of a guide), and the parts are the same, in the same order, in
  every language. Where two languages' parts do not line up, it starts from the
  beginning. A prayer with no words of its own in the language chosen (no Latin) goes on
  untouched; paused, it stays paused and Resume says the part in the new language; a
  press still waiting for its playlist asks again in the new language. Choosing another
  Rosary set, folding the novena day that prays, or pressing another prayer's megaphone
  stops the prayer, as leaving the page does.
- **Failures keep the place.** A clip that will not load is waited for and tried again
  (three tries in a row); a clip still not made after two minutes of waiting, or two
  minutes without an answer from the network, ends the prayer with the reason
  ("The audio could not be played." for the network or a file, "not ready yet" for the
  engine), and its place is kept: the megaphone is named "Resume praying along: …", the
  status adds "Press Resume to go on from where it stopped." (on screen, where the eye
  sees only the megaphone, "Press the megaphone to go on…"), and the next press goes on
  from the line that failed (or, in another language, from the start of its part). The
  place is forgotten when the button leaves the page. A line that can never be said
  keeps no place: the prayer cannot be prayed in full.

## Accessibility

A real button named for what it will do ("Pray along: Hail Mary", then "Pause praying
along: …", "Resume praying along: …"), a Stop button beside it while a prayer is under
way, and right of Stop the speed ("Speed 1x", "Speed 1.25x", "Speed 1.5x"), every change
said in a polite status region ("Preparing the audio…", "Paused.", "Speed 1.25x",
"Finished.", and at once, for a prayer with a line that can never be said, why it cannot
be prayed aloud), focus returned to the megaphone when Stop and the speed go, never
`disabled`, keyboard operable, lock-screen and headphone controls through the Media Session API, and a small
level meter that moves only for readers who have not asked for reduced motion. A speed
said in the status region holds it only until the next change of state, which is said in
its place. The same words are shown beside the buttons for sighted readers (hidden from
screen readers, which hear them once in the status region): "Preparing the audio…" or
"The next part is being prepared…" once it has taken a moment (never a flash for a
playlist that comes at once), "Paused.", the reason a prayer stopped until the next
press, "Finished." and "Stopped." for a few seconds; while it prays, the meter and the
pause glyph show it. A long message wraps under the buttons, and in a novena day's head
or the Rosary's head the buttons and their message go under the title rather than
squeeze it, so nothing scrolls sideways at 320px or 200% text. A prayer
whose button leaves the page (the reader navigates away or folds its day) stops. A pause
the device makes itself (a phone call, Siri, headphones taken out) is a pause like the
reader's own: "Paused." is said, the button offers to resume, and the lock screen's Play
resumes it.
