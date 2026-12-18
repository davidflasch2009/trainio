import { defineConfig } from "vite-plus";

const ignorePatterns = [
  "**/dist/**",
  "**/.expo/**",
  "legacy/**",
  "archive/**",
  "apps/web/public/css/**",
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
    categories: { correctness: "error", suspicious: "warn", perf: "warn" },
    rules: {
      "typescript/no-explicit-any": "error",
      "react/react-in-jsx-scope": "off",
      "react/style-prop-object": "off",
      "unicorn/no-array-sort": "off",
      "unicorn/no-array-reverse": "off",
    },
    options: { typeAware: true, typeCheck: true },
  },
  test: { exclude: ["legacy/**", "archive/**", "**/node_modules/**"] },
});
