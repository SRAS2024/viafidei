import { ScrollView, View } from "react-native";

/** Undone after each test: the places a test set. */
const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).forEach((reset) => reset()));

/**
 * Where things stand in the window (round 5 repair, F-bellrow on the tablet): the page's list is a
 * view 560 high under the bar, and `card` stands `cardAt` into the list's content, under the fold
 * at first. The list moves when asked (or stays put, `moves` false); `inView()` says whether the
 * card stands inside the list's view now. jest's own measures answer nothing. Undone after the test.
 */
export function windowPlaces(card: string, cardAt = 900, moves = true) {
  const view = { y: 120, height: 560 };
  const cardHeight = 140;
  let offset = 0;
  const measure = View.prototype.measureInWindow as unknown as jest.Mock;
  const scrollTo = ScrollView.prototype.scrollTo as unknown as jest.Mock;
  measure.mockImplementation(function (
    this: { props?: { testID?: string; scrollEventThrottle?: number } },
    to: (x: number, y: number, w: number, h: number) => void,
  ) {
    if (this.props?.testID === card) to(0, view.y + cardAt - offset, 600, cardHeight);
    else if (this instanceof ScrollView && this.props?.scrollEventThrottle) {
      to(0, view.y, 600, view.height);
    }
  });
  scrollTo.mockImplementation((to: { y?: number }) => {
    if (moves && typeof to?.y === "number") offset = to.y;
  });
  const top = () => view.y + cardAt - offset;
  undo.push(() => {
    measure.mockReset();
    scrollTo.mockReset();
  });
  return {
    inView: () => top() >= view.y && top() + cardHeight <= view.y + view.height,
    scrolls: scrollTo,
    /** 1.5 round 7: how far under the list view's top the card stands now. */
    belowTop: () => top() - view.y,
  };
}
