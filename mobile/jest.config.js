module.exports = {
  preset: "jest-expo/ios",
  setupFiles: ["./jest.setup.js"],
  testMatch: ["<rootDir>/__tests__/**/*.test.ts?(x)"],
  // The first whole-app render of a file also compiles the app (a new worktree has no cache), and
  // several runs share the machine: well past the default 5 s, and a test cut off half-way leaves
  // the router broken for the rest of its file. A hung test still fails.
  testTimeout: 30_000,
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|zustand|standard-navigation)",
  ],
};
