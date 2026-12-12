module.exports = {
  preset: "jest-expo/ios",
  setupFiles: ["./jest.setup.js"],
  setupFilesAfterEnv: ["./jest.each.js"],
  testMatch: ["<rootDir>/__tests__/**/*.test.ts?(x)"],
  // The first whole-app render of a file also compiles the app (a new worktree has no cache), and
  // several runs share the machine: well past the default 5 s, and a test cut off half-way leaves
  // the router broken for the rest of its file. A hung test still fails.
  testTimeout: 30_000,
  // A third of the cores, and a worker that has grown past 1 GB is replaced: these tests are short
  // of memory before cores. On a 15-core, 24 GB Mac the whole suite takes as long or less than
  // with a worker on every core, in half the memory, so three runs fit side by side.
  maxWorkers: "34%",
  workerIdleMemoryLimit: "1GB",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|zustand|standard-navigation)",
  ],
};
