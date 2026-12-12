/**
 * Lets a refresh that brought nothing leave the page alone, while the site builds on Next 15.5.
 *
 * router.refresh() reads the page on screen again. When no answer came, Next loaded the
 * whole page anew. For a link that is right, since it has to arrive somewhere; the page a
 * refresh is for is there already.
 *  - In Safari it took a reader back. Safari stops a page's requests as soon as it sets off for
 *    another address, Next took that for a lost connection, and its page load stopped the
 *    reader's own: whoever had just changed a goal and went elsewhere was on the goals again.
 *  - On a weak line it took the page away, and what was being typed there with it, for the
 *    browser's own "cannot be reached".
 *
 * Now such a refresh ends as one that Next itself gives up: with the page as it was. The same
 * goes for an answer that only says the server has failed. Any other answer does what it did,
 * a new version of the site among them. The window is told with a "vf:refresh-lost" event, and
 * the member's pages ask again (src/app/profile/ReadAgain.tsx).
 *
 * Next's newer routers have other files for this. Upgrade past them and this rule matches
 * nothing: delete this file, its rule in next.config.js and its test. If the files are there
 * but are not the ones this was written for, the build fails, because a quiet miss here brings
 * the fault back.
 */

/** Where a request for a page ends without one: no answer at all, or one that is no page. */
const NO_ANSWER = /return \{(\s*)flightData: url\.toString\(\),/g;
const NO_PAGE = /return doMpaNavigation\(responseUrl\.toString\(\)\);/g;

/** Where a refresh reads what came. */
const READ = "cache.lazyData.then(async (param)=>{";
const NOT_A_PAGE = /if \(typeof flightData === 'string'\) \{/g;

const MARKED = "noAnswer: ";
const LEFT_ALONE = `if (param.noAnswer || param.serverFailed) {
            window.dispatchEvent(new Event("vf:refresh-lost"));
            return state;
        }
        `;

const once = (source, pattern) => source.match(pattern)?.length === 1;

function refreshKeepsPage(source) {
  if (source.includes(MARKED) || source.includes(LEFT_ALONE)) return source;
  if (once(source, NO_ANSWER) && once(source, NO_PAGE)) {
    return source
      .replace(NO_ANSWER, `return {$1${MARKED}true,$1flightData: url.toString(),`)
      .replace(
        NO_PAGE,
        "return Object.assign(doMpaNavigation(responseUrl.toString()), { serverFailed: res.status >= 500 });",
      );
  }
  if (source.includes(READ) && once(source, NOT_A_PAGE)) {
    return source.replace(NOT_A_PAGE, (found) => LEFT_ALONE + found);
  }
  throw new Error(
    "router-refresh-keeps-page-loader: this Next's refresh is not one it knows. See " +
      "scripts/webpack/router-refresh-keeps-page-loader.js: check that a refresh whose request " +
      "fails leaves the page as it was.",
  );
}

module.exports = refreshKeepsPage;
