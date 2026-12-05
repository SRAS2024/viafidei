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
    // Every navigation goes through useNav (src/routes/nav.ts), so a page opens inside the
    // current tab and the tab bar stays (DESIGN-1.1 §2.2).
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    ignores: ["src/routes/nav.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "expo-router",
              importNames: ["useRouter", "router"],
              message: "Use useNav() from @/routes/nav: it opens a page inside the current tab.",
            },
          ],
        },
      ],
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
