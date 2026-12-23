import { defineConfig } from "vite-plus";

const ignorePatterns = [
  "**/dist/**",
  "**/.expo/**",
  "archive/**",
  "apps/web/public/css/**",
  "apps/mobile/assets/web/**",
  "apps/mobile/android/**",
  "apps/mobile/ios/**",
];

export default defineConfig({
  staged: {
    "*": ["vp fmt --no-error-on-unmatched-pattern", "vp lint --no-error-on-unmatched-pattern"],
  },
  fmt: { ignorePatterns, sortPackageJson: {} },
  lint: {
    ignorePatterns,
    plugins: ["eslint", "oxc", "react", "unicorn", "typescript"],
    categories: { correctness: "error", suspicious: "error", perf: "error" },
    rules: {
      "typescript/no-explicit-any": "error",
      "react/react-in-jsx-scope": "off",
      "react/style-prop-object": "off",
      "unicorn/no-array-sort": "off",
      "unicorn/no-array-reverse": "off",
      "unicorn/require-post-message-target-origin": "off",
    },
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    exclude: [
      "archive/**",
      "**/node_modules/**",
      // Needs the Firestore emulator: `pnpm --filter @trainio/firebase rules`.
      ...(process.env.FIRESTORE_EMULATOR_HOST ? [] : ["packages/firebase/src/rules.test.ts"]),
    ],
  },
});
