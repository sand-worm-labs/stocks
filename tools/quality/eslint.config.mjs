// The checks that keep code readable, for every app. They sit beside each app's own ESLint config, which checks types and correctness.
// Run from the repository root with `pnpm quality`. A limit is changed only with the reason beside it.
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

import sandworm from "./function-names.mjs";

const counted = { skipBlankLines: true, skipComments: true };

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next*/**",
      "**/migrations/**",
      // Generated from the contracts' build
      "**/*.abi.ts",
      "**/*bytecode.ts",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    // The apps' own disable comments are about their own configs
    linterOptions: { reportUnusedDisableDirectives: "off", noInlineConfig: true },
    plugins: { sonarjs, sandworm },
    rules: {
      "sandworm/function-names": "error",

      // One function, one job
      "max-lines-per-function": ["error", { max: 40, ...counted }],
      "max-lines": ["error", { max: 300, ...counted }],
      complexity: ["error", 10],
      "sonarjs/cognitive-complexity": ["error", 12],
      "max-depth": ["error", 3],
      // Four, as a NestJS service takes what it is given and (ownerId, id, input, context) reads well
      "max-params": ["error", 4],
      "max-nested-callbacks": ["error", 3],

      // One thing per line, early returns over nesting
      "no-nested-ternary": "error",
      "sonarjs/no-nested-conditional": "error",
      "sonarjs/no-nested-template-literals": "error",
      "no-else-return": "error",
      "id-length": ["error", { min: 2, exceptions: ["_", "i", "x", "y", "z"], properties: "never" }],

      // The marks of code that was pasted and not read
      "sonarjs/no-identical-functions": "error",
      "sonarjs/no-duplicated-branches": "error",
    },
  },
  {
    // JSX is long without being complicated: a component may be longer than a function that works something out
    files: ["**/*.tsx"],
    rules: { "max-lines-per-function": ["error", { max: 100, ...counted }] },
  },
  {
    // These only list the tools: each entry is a description and one call, so a long list is not a long job. The file limit still holds.
    files: ["apps/mcp/src/tools/**"],
    rules: { "max-lines-per-function": "off" },
  },
];
