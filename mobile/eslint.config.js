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
    // A day or an hour is never asked of the engine: it keeps the zone the app started in, and after
    // a flight its today is another day (src/i18n/civil.ts says it whole).
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}", "modules/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...[
          "CallExpression[callee.property.name=/^(get|set)(Day|Date|Month|FullYear|Hours|Minutes|Seconds|Milliseconds)$/]",
          "CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]",
          "NewExpression[callee.name='Date'][arguments.length>1]",
          "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']",
        ].map((selector) => ({
          selector,
          message:
            "The engine keeps the time zone the app started in. Today is todayHere() or useToday() (src/reminders/useToday.ts), a time is clockAt() or at() with the phone's zone (src/reminders/model.ts), and a date is counted in src/i18n/civil.ts and put into words by formatDate() or formatTime().",
        })),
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
