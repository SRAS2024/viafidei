# Google Play Console: what the Via Fidei build declares

Answers to copy into the Play Console for `com.averentium.viafidei`. Each one matches what
`tools/check-android-release.js` enforces on every release build, so a build that drifts from
these answers is stopped before it is uploaded.

## App content › Foreground service permissions

The app declares one foreground-service type, **Media playback**
(`android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK`, expo-audio's
`expo.modules.audio.service.AudioControlsService`, `foregroundServiceType="mediaPlayback"`).

- Feature: Pray along.
- Description for the declaration:
  "Pray along plays a spoken prayer (for example the Rosary or a novena) that the person
  starts with the Pray along button. The audio keeps playing when the screen locks or the
  person switches apps, with play, pause and stop on the lock screen and in the
  notification, until the prayer ends or the person stops it. Nothing plays without the
  person starting it."
- User impact if the service were deferred or interrupted: the prayer stops mid-way when the
  screen locks, which ends the prayer for people who pray with the screen off, including
  blind people who use a screen reader.
- Video (the Console asks for one): open a prayer (Hail Mary), choose Pray along, lock the
  phone, show that the prayer keeps playing and the lock-screen controls (pause, play, stop).

No other foreground-service type is declared: expo-location's two services are removed by
`plugins/withoutUnusedAndroidServices.js`, and the release check refuses any other type.

## Exact alarms

`SCHEDULE_EXACT_ALARM` is asked for on the Reminders screen ("Allow exact times"); without it
reminders arrive inexactly. It needs no declaration. `USE_EXACT_ALARM` (alarm-clock and calendar
apps only) is blocked in `app.config.ts` and refused by the release check.

## Account deletion

People delete their account in the app: Profile › Account management › Delete account (since 1.4
Account management is a page of its own). The app confirms first ("Delete your account?"), then
asks for the password, and the account, with its saved content (favorites until 1.4), journals,
saved readings, goals, milestones, the sacraments recorded (since 1.5) and prayer streak, is deleted at once. It stays reachable from the Terms & Conditions
page a member is shown for a new version too ("Delete my account instead"), before that version is
accepted, and the server never holds a deletion for it. The public page Google Play asks for:
https://etviafidei.com/account-deletion.

## Icons

- Notification small icon: `assets/images/notification-icon.png`, rendered from
  `assets/images/cross-outline.svg` (a plain white outline of a Latin cross on transparent).
- Android 13+ themed icon: `assets/images/monochrome-icon.png`, rendered from
  `assets/images/cross-outline-monochrome.svg`.
- Re-render both with `npm run icons:android` after changing a drawing.
