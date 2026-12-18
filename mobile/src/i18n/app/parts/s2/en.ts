/**
 * S2's app words for 1.1 (Profile, Parish, account; DESIGN-1.1 §9.3, §10.8).
 * Spread after the base dictionary (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const s2en = {
  "profile.accountManagement": "Account management",
  "profile.helpAbout": "Help & about",
  "profile.photo": "Profile photo",
  "profile.photo.none": "none",
  "profile.photo.set": "set",
  "profile.photo.hint": "Changes or removes your photo.",
  "profile.photo.choose": "Choose from library",
  "profile.photo.remove": "Remove photo",
  "profile.photo.removeConfirm": "Remove photo?",
  "profile.photo.removed": "Photo removed",
  "profile.email.verified": "Verified",
  "profile.email.notVerified": "Not verified",
  "account.name.title": "Name",
  "account.name.required": "Please type your first and last name.",
  "account.passwordMissing": "Type your password.",
  "account.saved": "Saved",
  "account.deleting": "Deleting…",
  "account.syncNote":
    "With an account, your saved content, settings and “My Parish” follow you on your other devices and on the website.",
  "parish.choose.title": "Choose your parish",
  "parish.choose.lede": "Your parish's page and website, right here.",
  "parish.nearMe": "Parishes near me",
  "parish.cancelChange": "Keep my parish",
  "parish.nowYours": "{name} is now your parish.",
  "parish.page": "Parish page",
  "parish.menu.openWebsite": "Open website in browser",
  "parish.web.loaded": "{title} loaded",
  "parish.web.loadedNoTitle": "Website loaded",
  "parish.web.back": "Previous page",
  "parish.web.forward": "Next page",
  "parish.web.reload": "Reload",
  "parish.web.stop": "Stop loading",
  "parish.web.openBrowser": "Open in browser",
  "parish.web.none": "No website is listed for this parish yet.",
  "parish.web.cantShow": "This parish's website can't be shown in the app.",
  "parish.web.elsewhere": "This parish's website is on {host}, which opens in your browser.",
  "parish.web.open": "Open website",
  "parish.web.tryAgain": "Try again",
  "parish.web.downloading": "Opening the file in your browser…",
  "parish.web.lackPermission": "The file opens in your browser.",
  "parish.mapCredit": "Map data © OpenStreetMap contributors",
} as const;

export type S2Key = keyof typeof s2en;
export type S2Dict = Record<S2Key, string>;
