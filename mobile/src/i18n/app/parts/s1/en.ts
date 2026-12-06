/**
 * S1's app words for 1.1 (shell, first open; DESIGN-1.1 §9.3, §10.8).
 * Spread after the base dictionary (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 *
 * onboarding.location.body is, word for word, the location purpose string in
 * locales/<lang>.json (the privacy label's sentence; __tests__/onboarding.test.tsx holds them
 * together).
 */
export const s1en = {
  "tabs.prayers": "Prayers",
  "onboarding.location.title": "Find parishes near you",
  "onboarding.location.body":
    "When you tap Parishes near me, Via Fidei sends your approximate location (about 1\u00a0km) to find parishes near you. It is not linked to your account.",
  "onboarding.notifications.title": "Daily readings and reminders",
  "onboarding.notifications.body":
    "Via Fidei can remind you of the day's readings and the prayers you choose, at the times you set. Nothing else is sent.",
  "onboarding.changeLater": "You can change this later in Settings.",
  "onboarding.continue": "Continue",
  "welcome.continueWithout": "Continue without an account",
} as const;

export type S1Key = keyof typeof s1en;
export type S1Dict = Record<S1Key, string>;
