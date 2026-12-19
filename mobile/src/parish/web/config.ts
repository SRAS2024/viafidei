/**
 * The parish website inside the Parish tab (DESIGN-1.1 §6, §12 decision 1). If App Review or
 * Google Play objects to the web view, set this to false: every parish with a website then
 * shows its card with an "Open website" button (state D's path), and nothing else changes.
 */
export const PARISH_WEB_IN_APP = true;

/**
 * A first page from which nothing has come in this long on screen is not answering (1.5: W; it
 * was "can't show", state D). The clock runs only while the Parish tab is shown and the app is in
 * front; it starts again each time more of the page comes (its load progress is life: 1.5
 * review, owner), and it stops for good once the page is drawn (the guard's word when its
 * document is read) or its load ends. A slow site that works is never cut off: Holy Name
 * Cathedral (Sucuri) took about 5 s to its first byte and 10 s for its page, and a cold web
 * view reported little progress for longer than 20 s (the 1.1 build 3 limit, and its rule of
 * half the progress, showed "can't show" on every first load).
 */
export const FIRST_LOAD_TIMEOUT_MS = 60_000;

/**
 * However its progress keeps coming, a first page that is still not there after this long in all
 * (counted as the minute above: the tab shown, the app in front) is not answering either (1.5
 * review): a page that only trickles never keeps a blank web view on screen for good.
 */
export const FIRST_LOAD_MAX_MS = 5 * 60_000;
