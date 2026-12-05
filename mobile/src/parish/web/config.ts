/**
 * The parish website inside the Parish tab (DESIGN-1.1 §6, §12 decision 1). If App Review or
 * Google Play objects to the web view, set this to false: every parish with a website then
 * shows its card with an "Open website" button (state D's path), and nothing else changes.
 */
export const PARISH_WEB_IN_APP = true;

/**
 * A first page that has not shown by then is "can't show" (state D). A page already on screen
 * (its load past FIRST_PAGE_SHOWN_PROGRESS) keeps its place while a slow part still loads (a
 * livestream, a large picture): on a cold Android web view a real parish site was visible at
 * 10 s yet still loading at 20 s, and was replaced by "can't show".
 */
export const FIRST_LOAD_TIMEOUT_MS = 20_000;
export const FIRST_PAGE_SHOWN_PROGRESS = 0.5;
