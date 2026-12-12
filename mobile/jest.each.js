/* eslint-disable no-undef */
// One screen reader for the whole app (src/a11y/voice.ts, language.ts): what a test left on its
// way, with its own clock, is not waited for by the next one, and nobody has told it a language.
beforeEach(() => {
  require("./src/a11y/voice").forgetTheVoice();
  require("./src/a11y/language").forgetTheLanguage();
});
