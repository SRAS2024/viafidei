// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["node_modules/*", "ios/*", "android/*", "dist/*", ".expo/*", "src/i18n/site/*"],
  },
  {
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["scripts/**", "tools/**", "**/*.config.js", "babel.config.js"],
    rules: { "no-console": "off" },
  },
  {
    // Config plugins and release tools run in Node (CommonJS).
    files: ["plugins/**/*.js", "tools/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        __dirname: "readonly",
        require: "readonly",
        module: "writable",
        process: "readonly",
      },
    },
  },
]);
