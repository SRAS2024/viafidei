/* eslint-disable no-undef */
// One screen reader for the whole app (src/a11y/voice.ts): what a test left on its way, with its
// own clock, is not waited for by the next one, and not said when the tests are over.
const forget = () => require("./src/a11y/voice").forgetTheVoice();
beforeEach(forget);
afterEach(forget);
