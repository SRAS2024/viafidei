/**
 * Mends one fault of the React that Next 15.5 bundles, while the site builds.
 *
 * A page could be thrown away and drawn again while it loaded, with "Minified React error
 * #418" in the console: one load in seven with eight pages loading at once, one in a hundred
 * with one. Nothing looked different, but every element was new, so a screen reader lost its
 * place, and focus and anything typed went with the old ones.
 *
 * React goes through the server's HTML element by element, and keeps a finger on the next one
 * to take over (nextHydratableInstance). It takes an element, moves the finger to the first
 * thing inside, and looks at the element's children. One of them can be a part of the
 * server's answer that has not arrived: a long answer puts its later parts into rows of their
 * own. React then yields for a moment, and if the row lands in that moment it begins the same
 * element again, without putting the finger back. The element now looks for itself among its
 * own children, and either finds none or takes a wrong one, and everything after it fails.
 *
 * So before the element is begun again, the finger goes back to what it had taken: the
 * element itself, or for <head>, which keeps the place outside it, that place.
 *
 * tests/build/react-hydration-replay-loader.test.ts shows the fault in the React as shipped.
 * When that test fails, Next has taken a React without the fault: delete this file then,
 * along with its rule in next.config.js. A React this file does not know fails the build,
 * because a quiet miss here brings the fault back.
 */

// The start of the replay, and the branch of it that begins an element again. The builds
// name the element differently (`next`, `unitOfWork`).
const REPLAY = /function replaySuspendedUnitOfWork\(unitOfWork\) \{/g;
const BEGUN_AGAIN = /default:(\s*)unwindInterruptedWork\((\w+), (\w+)\),/g;

/** What the mended code reads; a React without one of them is not the one this was written for. */
const USED = [
  "function popToNextHostParent(fiber) {",
  "function isSingletonScope(type) {",
  "previousHydratableOnEnteringScopedSingleton = null",
  "nextHydratableInstance = getNextHydratable(",
];

const PUT_BACK = `function putHydrationBack(current, fiber) {
  if (null !== current || !isHydrating) return;
  if (5 === fiber.tag && null !== fiber.stateNode) {
    popToNextHostParent(fiber);
    nextHydratableInstance = fiber.stateNode;
  } else if (27 === fiber.tag && isSingletonScope(fiber.type)) {
    popToNextHostParent(fiber);
    nextHydratableInstance = previousHydratableOnEnteringScopedSingleton;
    previousHydratableOnEnteringScopedSingleton = null;
  }
}
`;

function putHydrationBackBeforeReplay(source) {
  if (source.includes(PUT_BACK)) return source;
  const known =
    source.match(REPLAY)?.length === 1 &&
    source.match(BEGUN_AGAIN)?.length === 1 &&
    USED.every((part) => source.includes(part));
  if (!known) {
    throw new Error(
      "react-hydration-replay-loader: this React's replaySuspendedUnitOfWork is not one it knows. " +
        "See scripts/webpack/react-hydration-replay-loader.js: check that an element begun again " +
        "while hydrating still looks for itself in the right place.",
    );
  }
  return source
    .replace(REPLAY, (start) => PUT_BACK + start)
    .replace(BEGUN_AGAIN, "default:$1putHydrationBack($2, $3),$1  unwindInterruptedWork($2, $3),");
}

module.exports = putHydrationBackBeforeReplay;
