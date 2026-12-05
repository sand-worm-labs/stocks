# Code quality checks

Each app's own ESLint and TypeScript settings check that the code is correct. These check that it can be read.

```bash
pnpm quality:setup   # once
pnpm quality         # function names and size, then copy-paste
pnpm quality:unused  # files, exports and packages nothing uses (web)
```

| Check | Fails on |
| --- | --- |
| `sandworm/function-names` ([function-names.mjs](function-names.mjs)) | a name that doesn't start with a verb, `is`/`has`/`can`, or `to`/`from`/`with`/`on`/`use` |
| ESLint size rules ([eslint.config.mjs](eslint.config.mjs)) | functions over 40 lines (components 100), files over 300, deep nesting, high complexity, over 4 parameters |
| ESLint readability rules | nested ternaries and template literals, `else` after `return`, one-letter names |
| `eslint-plugin-sonarjs` | identical functions and branches |
| jscpd | more than 4.2% of the code copied (see below) |

## What was already there

`suppressions.json` records the violations that existed when the checks were added, per file and rule, so `pnpm quality` fails only
when a file gets worse. When you fix some, record the smaller count: `pnpm quality:functions --prune-suppressions`. Never add to it.

Copy-paste has no per-file record, so its limit in [jscpd.json](jscpd.json) is where the code stood: 4.1% when added, nearly all
of it the web app's copy of the API's logic, which goes as the pages move over (`docs/design/api-owns-the-logic.md`). Lower the
limit as that happens; never raise it.

No tool can tell whether a name is the *right* one: that is for review.
