/**
 * Lets a page go that the reader gave up before it came, while the site builds on Next 15.5.
 *
 * A link moves the address and shows the next page's placeholder at once, and asks for the page
 * after that. Back and Forward ask too, for a page the router no longer holds (after a reload it
 * holds one). On a slow line the reader may be somewhere else before it comes. Then:
 *  - A request that failed made Next load the page it was for, wherever the reader was by then.
 *    In Safari no fault was needed: as soon as it sets off for another address it stops a page's
 *    requests, and refuses new ones until it arrives. Whoever opened a saint, went Back, and then
 *    reloaded the list or logged out was on the saint's page instead. In the same way a link
 *    whose page was still awaited won over the address chosen after it.
 *  - A page that came took the place of the one on show, under that one's address: the list of
 *    saints where the address, and the reader, were at one saint.
 *  - Or Next threw the page away and still took it for asked for. A return to it led to the
 *    placeholder, and nothing ever took its place.
 *
 * Now what comes for a page that the reader has left changes nothing, and every return asks for
 * what is missing. And a page whose request got no answer is asked for again each second, before
 * the browser is sent there after eight; by then, a browser that set off for another address has
 * arrived. Once more is enough where no connection is, or a server that says it has failed.
 * (router-refresh-keeps-page-loader.js marks these answers: the same fault in a page read again.)
 *
 * Next's newer routers have other files for this. Upgrade past them and this rule matches
 * nothing: delete this file, its rule in next.config.js and its test, and see whether
 * e2e/slow-line.spec.ts still holds. If the files are there but are not the ones this was
 * written for, the build fails, because a quiet miss here brings the faults back.
 */

/** layout-router.js: the page on show finds its content missing, and asks unless it has. */
const MISSING = /if \(lazyData === null\) \{/g;
const ASKS =
  /cacheNode\.lazyData = lazyData = ((?:\(0, _fetchserverresponse\.fetchServerResponse\)|fetchServerResponse)\(new URL\(url, location\.origin\), \{[^{}]*\}\))\.then\(\(serverResponse\)=>\{/g;

/** server-patch-reducer.js: what came is put in its place. */
const PLACES = /function serverPatchReducer\(state, action\) \{/g;

/** navigate-reducer.js: the page a link leads to is awaited. */
const AWAITS = /return data\.then\(\(param\)=>\{/g;

/** In both: no page came, only the address of one for the browser to load. */
const NO_PAGE = /if \(typeof flightData === 'string'\) \{/g;

/** Each arrival at a page has a tree of its own, so this asks once for each. */
const NOT_ASKED_YET = "if (lazyData === null || cacheNode.askedFor !== fullTree) {";

/** Two trees show the same page when their segments agree, whatever marks stand beside them. */
const SAME_PAGE = `
function samePage(a, b) {
    const slots = Object.keys(a[1]);
    return JSON.stringify(a[0]) === JSON.stringify(b[0]) && slots.length === Object.keys(b[1]).length && slots.every((slot)=>b[1][slot] && samePage(a[1][slot], b[1][slot]));
}
`;

/** For a page that did not come. `since` is when the first request for it failed. */
const ASK_AGAIN = `
function worthAsking({ noAnswer, serverFailed }, since) {
    if (!since) return noAnswer || serverFailed;
    return noAnswer && navigator.onLine && Date.now() - since < 8000;
}
function askAgain(ask, asked, since = Date.now()) {
    return new Promise((go)=>setTimeout(go, asked + 1000 - Date.now())).then(()=>ask(since));
}
`;

const once = (source, ...patterns) =>
  patterns.every((pattern) => source.match(pattern)?.length === 1);

function letsAPageGo(source) {
  if (source.includes(SAME_PAGE) || source.includes(ASK_AGAIN)) return source;
  if (once(source, MISSING, ASKS)) {
    return (
      source.replace(MISSING, NOT_ASKED_YET).replace(
        ASKS,
        (_, request) => `cacheNode.askedFor = fullTree;
            const ask = (since)=>{
                const asked = Date.now();
                return ${request}.then((answer)=>worthAsking(answer, since) ? askAgain(ask, asked, since) : answer);
            };
            cacheNode.lazyData = lazyData = ask().then((serverResponse)=>{`,
      ) + ASK_AGAIN
    );
  }
  if (once(source, PLACES, NO_PAGE)) {
    return (
      source.replace(
        PLACES,
        (found) => `${found}
    if (!samePage(action.previousTree, state.tree)) return state;`,
      ) + SAME_PAGE
    );
  }
  if (once(source, AWAITS, NO_PAGE)) {
    return (
      source.replace(
        NO_PAGE,
        (found) => `if (worthAsking(param, action.since)) {
            state.prefetchCache.delete(prefetchValues.key);
            return askAgain((since)=>navigateReducer(state, {
                    ...action,
                    since
                }), prefetchValues.prefetchTime, action.since);
        }
        ${found}`,
      ) + ASK_AGAIN
    );
  }
  throw new Error(
    "router-lets-a-page-go-loader: this Next's router is not one it knows. See " +
      "scripts/webpack/router-lets-a-page-go-loader.js: check that a page left before it has " +
      "come neither calls the reader back, nor takes another page's place, nor stays empty.",
  );
}

module.exports = letsAPageGo;
