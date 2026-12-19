/**
 * The page guard (GUARD_JS, DESIGN-1.1 §6.4): injected before the parish site's own scripts,
 * in the main frame only. It never changes how the site looks. It
 *
 * 1. removes `<iframe>`, `<embed>` and `<object>` elements that show a giving page, as they
 *    appear;
 * 2. turns a tapped download link (a `download` attribute or a file extension; a PDF too on
 *    Android) into `{ open, outside: true }`;
 * 3. replaces `window.open` with a message `{ open }` (the app decides);
 * 4. stops a form that leaves the site or gives (D1): a GET form opens its full address
 *    outside; a POST form opens the current page outside, so the person can finish there
 *    (a PayPal "Donate" button is a POST form its action alone cannot complete);
 * 5. records taps and key presses as `{ gesture: 1 }`, at most once every 250 ms (D2). The
 *    tap that submits a form or follows a download link is recorded before that message
 *    (the listeners run in the order they were added), so the app opens it outside; a
 *    script's own `form.submit()` or `window.open` without a tap opens nothing;
 * 6. says `{ shown: 1 }` once its page's document is read (DOMContentLoaded): the page is on
 *    screen, so the app stops waiting for the first page however long its pictures take;
 * 7. Android only (1.2): says `{ top: 1 }` while the site may be pulled down to reload, that
 *    is at its very top with nothing in it scrolled away from its own top (an open menu, a
 *    scrolling box) and no two fingers on it, and `{ top: 0 }` at once when it may not. "At
 *    the top" waits until no finger is on the screen, so a drag that scrolls up to the top
 *    goes on scrolling and never turns into a reload. It is said again as the document is
 *    read and loaded and each time the fingers lift (the app forgets it as each page starts).
 *
 * The app never trusts these messages: a page that fakes them can at most open a link in
 * the browser, never load another site inside the app (ParishWebView.onGuardMessage). Every
 * message carries this web view's nonce (a fresh one each time it is drawn), which a frame of
 * another site inside the page never sees, and the app also refuses a message whose frame is
 * not the parish's own site.
 * Built from the same lists as policy.ts and giving.ts; __tests__/parish-guard.test.ts runs
 * it on a document and checks that it decides as they do.
 */
import { GIVING_HOSTS, GIVING_SUBDOMAINS, GIVING_WORD_PATTERN } from "./giving";
import type { Scope } from "./policy";

const DOWNLOADS = [
  "zip",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "rtf",
  "ics",
  "vcf",
  "apk",
  "dmg",
  "exe",
  "pkg",
  "mp3",
  "m4a",
  "wav",
  "mp4",
  "mov",
];

/** A message the guard posts (anything else is ignored). */
export type GuardMessage =
  | { kind: "gesture" }
  | { kind: "shown" }
  | { kind: "top"; top: boolean }
  | { kind: "open"; url: string; outside: boolean };

/**
 * Pure: a posted message read defensively (the page cannot command the app). With a `nonce`,
 * only a message that carries it counts (the guard's own, not a frame's).
 */
export function readGuardMessage(data: unknown, nonce = ""): GuardMessage | null {
  if (typeof data !== "string" || data.length > 9000) return null;
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  if (nonce && o.n !== nonce) return null;
  if (o.gesture === 1) return { kind: "gesture" };
  if (o.shown === 1) return { kind: "shown" };
  if (o.top === 1 || o.top === 0) return { kind: "top", top: o.top === 1 };
  if (typeof o.open === "string" && o.open.length <= 8192) {
    return { kind: "open", url: o.open, outside: o.outside === true };
  }
  return null;
}

/** JSON as a script literal (U+2028 and U+2029 end a line in older engines). */
function literal(value: unknown): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * 1.5 polish: a quiet try loads the parish's site out of sight while the Parish tab shows its card
 * (app/(tabs)/(parish)/parish.tsx), and the screen reader is on the card. A dialog the site opens
 * meanwhile (alert, confirm, prompt) would come over the card with the system's own button (in
 * English), and VoiceOver or TalkBack would be taken into a site nobody sees, at every try. So
 * while the web view is a quiet try's, injected before the site's own scripts (in front of the
 * guard, in the main frame), the page's dialogs are answered at once as nobody there can answer
 * them: alert does nothing, confirm says no (false), prompt gives nothing (null).
 * DIALOGS_BACK_JS gives them back once the page is on screen: the page's own again (a reference
 * the site kept meanwhile reaches them too), except where the site has put its own in their place.
 */
export const QUIET_DIALOGS_JS = `(function () {
  "use strict";
  if (window.__vfDialogs) { return; }
  var quiet = true;
  var answers = { alert: undefined, confirm: false, prompt: null };
  var own = {}, stand = {};
  Object.keys(answers).forEach(function (name) {
    var real = window[name];
    own[name] = real;
    stand[name] = function () {
      if (quiet || typeof real !== "function") { return answers[name]; }
      return real.apply(window, arguments);
    };
    try { window[name] = stand[name]; } catch (e) {}
  });
  window.__vfDialogs = function () {
    quiet = false;
    Object.keys(stand).forEach(function (name) {
      try { if (window[name] === stand[name]) { window[name] = own[name]; } } catch (e) {}
    });
  };
})();
`;

/**
 * The page's own dialogs back, on the page that is on screen now (1.5 polish); nothing where they
 * were never quieted.
 */
export const DIALOGS_BACK_JS = `(function () {
  if (typeof window.__vfDialogs === "function") { window.__vfDialogs(); }
})();
true;`;

/** A fresh nonce for one web view (only its own guard knows it; frames never see it). */
export function guardNonce(random: () => number = Math.random): string {
  let n = "";
  while (n.length < 24) n += Math.floor(random() * 0x100000000).toString(36);
  return n.slice(0, 24);
}

/**
 * The guard for these scopes on this platform (a script string for the web view). With a
 * `nonce`, every message carries it (`n`).
 */
export function buildGuardJs(
  scopes: readonly Scope[],
  platform: "ios" | "android",
  nonce = "",
): string {
  const config = {
    nonce,
    scopes,
    givingHosts: GIVING_HOSTS,
    givingSubdomains: GIVING_SUBDOMAINS,
    givingWord: GIVING_WORD_PATTERN,
    downloads: platform === "android" ? [...DOWNLOADS, "pdf"] : DOWNLOADS,
    // Android's pull down to reload is the app's own (iOS's is the web view's).
    pull: platform === "android",
  };
  return `(function () {
  "use strict";
  if (window.__vfGuard) { window.__vfGuard(${literal(scopes)}); return; }
  var cfg = ${literal(config)};
  window.__vfGuard = function (s) { if (Array.isArray(s)) { cfg.scopes = s; } };
  var givingRe = new RegExp(cfg.givingWord);
  var downloadRe = new RegExp("\\\\.(" + cfg.downloads.join("|") + ")$", "i");
  function post(msg) {
    if (cfg.nonce) { msg.n = cfg.nonce; }
    try { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch (e) {}
  }
  var lastGesture = 0;
  function gesture() {
    var now = Date.now();
    if (now - lastGesture >= 250) { lastGesture = now; post({ gesture: 1 }); }
  }
  ["pointerdown", "click", "keydown"].forEach(function (type) {
    document.addEventListener(type, gesture, true);
  });
  function shown() { post({ shown: 1 }); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", shown, { once: true });
  } else {
    setTimeout(shown, 0);
  }
  if (cfg.pull) {
    var fingers = 0, atTop = null, moved = [];
    var away = function () {
      var se = document.scrollingElement || document.documentElement;
      if ((window.scrollY || 0) > 0 || (se && se.scrollTop > 0)) { return true; }
      var vv = window.visualViewport;
      if (vv && vv.offsetTop > 0) { return true; }
      moved = moved.filter(function (el) { return el.isConnected && el.scrollTop > 0; });
      return moved.some(function (el) { return el.getClientRects().length > 0; });
    };
    var report = function (again) {
      var top = false;
      try { top = !away(); } catch (e) {}
      if (top && fingers > 0) { return; }
      if (top !== atTop || (top && again)) { atTop = top; post({ top: top ? 1 : 0 }); }
    };
    var passive = { capture: true, passive: true };
    document.addEventListener("scroll", function (e) {
      var el = e.target;
      if (el && el.nodeType === 1 && el.scrollTop > 0 && moved.indexOf(el) < 0) { moved.push(el); }
      report(false);
    }, passive);
    document.addEventListener("touchstart", function (e) {
      fingers = e.touches ? e.touches.length : 1;
      if (fingers > 1 && atTop !== false) { atTop = false; post({ top: 0 }); }
    }, passive);
    var lift = function (e) {
      fingers = e.touches ? e.touches.length : 0;
      if (fingers > 0) { return; }
      report(true);
      setTimeout(function () { report(false); }, 400);
    };
    document.addEventListener("touchend", lift, passive);
    document.addEventListener("touchcancel", lift, passive);
    var again = function () { report(true); };
    document.addEventListener("DOMContentLoaded", again);
    window.addEventListener("load", again);
    window.addEventListener("pageshow", again);
    report(true);
  }
  function parse(href) {
    try { return new URL(href, document.baseURI || location.href); } catch (e) { return null; }
  }
  function web(u) { return !!u && (u.protocol === "https:" || u.protocol === "http:"); }
  function hostIs(h, e) { return h === e || (h.length > e.length && h.slice(-e.length - 1) === "." + e); }
  function inScope(u) {
    for (var i = 0; i < cfg.scopes.length; i++) {
      var s = cfg.scopes[i];
      var h = u.hostname;
      var ok = s.exact ? (h === s.root || h === "www." + s.root) : (h === s.root || hostIs(h, s.root));
      if (!ok) { continue; }
      if (!s.pathPrefix || u.pathname === s.pathPrefix || u.pathname.indexOf(s.pathPrefix + "/") === 0) { return true; }
    }
    return false;
  }
  function norm(piece) {
    var s = String(piece).replace(/\\+/g, " ");
    try { s = decodeURIComponent(s); } catch (e) {}
    s = s.toLowerCase();
    try { s = s.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").normalize("NFC"); } catch (e) {}
    return s.replace(/[\\u0111\\u00f0]/g, "d").replace(/\\u0142/g, "l")
      .replace(/\\u00f8/g, "o").replace(/[\\s!-\\/:-@\\[-\`{-~]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function word(piece) { var n = norm(piece); return n.length > 0 && givingRe.test(n); }
  function isGiving(u) {
    var h = u.hostname, i;
    for (i = 0; i < cfg.givingHosts.length; i++) { if (hostIs(h, cfg.givingHosts[i])) { return true; } }
    var labels = h.split(".");
    if (labels.length > 2 && cfg.givingSubdomains.indexOf(labels[0]) !== -1) { return true; }
    var segs = u.pathname.split("/");
    for (i = 0; i < segs.length; i++) { if (segs[i] && word(segs[i])) { return true; } }
    var q = u.search.replace(/^\\?/, "");
    if (!q) { return false; }
    var pairs = q.split("&");
    for (i = 0; i < pairs.length; i++) {
      var eq = pairs[i].indexOf("=");
      var name = eq === -1 ? pairs[i] : pairs[i].slice(0, eq);
      var value = eq === -1 ? "" : pairs[i].slice(eq + 1);
      if (word(name) || word(value)) { return true; }
    }
    return false;
  }
  window.__vfIsGiving = function (href) { var u = parse(href); return web(u) && isGiving(u); };
  window.__vfInScope = function (href) { var u = parse(href); return web(u) && inScope(u); };
  function givingFrame(el) {
    var src = el.getAttribute("src") || el.getAttribute("data") || "";
    var u = src ? parse(src) : null;
    return web(u) && isGiving(u);
  }
  function sweep(node) {
    if (!node || node.nodeType !== 1) { return; }
    if (node.matches && node.matches("iframe,embed,object")) {
      if (givingFrame(node)) { node.remove(); }
      return;
    }
    var list = node.querySelectorAll ? node.querySelectorAll("iframe,embed,object") : [];
    for (var i = 0; i < list.length; i++) { if (givingFrame(list[i])) { list[i].remove(); } }
  }
  try {
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        if (r.type === "attributes") { sweep(r.target); return; }
        for (var i = 0; i < r.addedNodes.length; i++) { sweep(r.addedNodes[i]); }
      });
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "data"] });
  } catch (e) {}
  document.addEventListener("click", function (e) {
    var t = e.target;
    var a = t && t.closest ? t.closest("a[href]") : null;
    if (!a) { return; }
    var u = parse(a.href);
    if (!web(u)) { return; }
    if (a.hasAttribute("download") || downloadRe.test(u.pathname)) {
      e.preventDefault();
      post({ open: u.href, outside: true });
    }
  }, true);
  try {
    window.open = function (url) {
      var u = url ? parse(String(url)) : null;
      if (u) { post({ open: u.href }); }
      return null;
    };
  } catch (e) {}
  function formTarget(form, sub) {
    var custom = sub && sub.hasAttribute && sub.hasAttribute("formaction");
    var action = custom ? sub.formAction : form.getAttribute("action") ? form.action : location.href;
    var method = String((sub && sub.hasAttribute && sub.hasAttribute("formmethod") ? sub.formMethod : form.method) || "get").toLowerCase();
    var u = parse(action);
    if (!u) { return null; }
    if (method === "get") {
      var data;
      try { data = new FormData(form, sub || undefined); } catch (e) { data = new FormData(form); }
      var qs = new URLSearchParams(data).toString();
      u.search = qs ? "?" + qs : "";
      u.hash = "";
    }
    return { u: u, method: method };
  }
  function allowSubmit(form, sub, event) {
    var t = formTarget(form, sub);
    if (!t || t.method === "dialog") { return true; }
    if (web(t.u) && inScope(t.u) && !isGiving(t.u)) { return true; }
    if (event) { event.preventDefault(); }
    post({ open: t.method === "post" ? location.href : t.u.href, outside: true });
    return false;
  }
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f && f.tagName === "FORM") { allowSubmit(f, e.submitter || null, e); }
  }, true);
  try {
    var nativeSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
      if (allowSubmit(this, null, null)) { return nativeSubmit.call(this); }
    };
  } catch (e) {}
})();
true;`;
}
