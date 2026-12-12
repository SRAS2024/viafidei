/* eslint-disable no-undef */
// One screen reader for the whole app (src/a11y/voice.ts, language.ts): what a test left on its
// way, with its own clock, is not waited for by the next one, and not said when the tests are
// over; and nobody has told it a language.
const forget = () => {
  require("./src/a11y/voice").forgetTheVoice();
  require("./src/a11y/language").forgetTheLanguage();
};
beforeEach(forget);
afterEach(forget);
