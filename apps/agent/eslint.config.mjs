// typescript-eslint's strict and stylistic presets, with type information. Layout is Prettier's job, not ESLint's.
// A rule is turned off or changed only with the reason beside it.
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["node_modules/", "*.config.*"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // The code uses `type` for every shape, in this app and the others
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      // `return send(...)` is how a route refuses and stops in one line
      "@typescript-eslint/no-confusing-void-expression": "off",
      // A tool's `execute` must return a promise whether or not it has anything to wait for
      "@typescript-eslint/require-await": "off",
      // An empty setting (`KEY=`) means unset, so `||` on a string is meant
      "@typescript-eslint/prefer-nullish-coalescing": [
        "error",
        { ignorePrimitives: { string: true } },
      ],
      // A number in a message reads the same as it does anywhere else
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
    },
  },
  {
    // A test's fakes stand in for async things, and a wrong assumption in a test fails the test
    files: ["test/**"],
    rules: {
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  }
);
