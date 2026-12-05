/**
 * The parish website inside the Parish tab (DESIGN-1.1 §6, §12 decision 1). If App Review or
 * Google Play objects to the web view, set this to false: every parish with a website then
 * shows its card with an "Open website" button (state D's path), and nothing else changes.
 */
export const PARISH_WEB_IN_APP = true;

/** A first page that has not finished loading by then is shown as "can't show" (state D). */
export const FIRST_LOAD_TIMEOUT_MS = 20_000;
