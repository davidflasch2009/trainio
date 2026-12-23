# AGENTS.md

Trainio. Workout tracker, plan builder and progress tracker. Public repo on GitHub, all rights reserved (`LICENSE`).
If a rule here fights the task, say so and get sign-off before breaking it.

## Layout

One pnpm workspace: the web app, the phone app that shows it, and shared logic. GitHub Pages serves `apps/web`.

- `apps/web`: React + Vite + Tailwind. The app, in the browser and on the phone.
- `apps/mobile`: Expo / React Native for iOS and Android. It has no screens: it shows `apps/web`, built into one file (`pnpm page`), in a web view and does what a page cannot: storage, notifications, vibration, sharing, sign-in. `apps/web/src/device.ts` and `apps/mobile/src/shell.tsx` are the 2 ends, `@trainio/core/bridge` the messages between them.
- `packages/core`: pure logic both apps import as `@trainio/core/<file>`. Anything that decides lives here, with its test.
- `archive/`: frozen, nothing changes there. `archive/legacy/` is the former build-less PWA the apps were ported from (#44), `archive/designs/` the dropped designs.

There is no desktop app; the web app covers the desktop.

Accounts and sync run on Firebase (Auth + Firestore, project `trainio-32d4b`): every doc lives at `users/{uid}/{collection}/{id}` in the shape `@trainio/core/firestore` writes, which the former PWA wrote too, so existing accounts keep working. Stored values (muscle and equipment names, categories, ids) are that wire format; never rename them, map them to labels in the UI.

The UI follows `docs/styleguide.md`. Every UI string is a key in `@trainio/core/i18n`, in English and German. Everything a user records is a doc in `@trainio/core/store`: saved on the device first, never hard-deleted on the device (a tombstone without its content, for sync; Firestore gets a delete), newest `updatedAt` wins; an edit always stamps later than the doc it replaces.

A feature built in `apps/web` is in the phone app too. A browser feature that a web view lacks (check it there) goes through the bridge; the feature is done when it works in both.
The code is the spec of what the apps do. CI runs `pnpm --filter @trainio/web parity` on every PR that touches `apps/web` or `packages/core`: it compares every web page with `main` at 390 px with touch and at 1280 px (see `docs/styleguide.md`) and uploads the views that differ as the artifact `parity-diff-<design>`. A full run stalls the dev server, so a session runs it locally only for the steps it changes (`ONLY`, `DESIGNS`). A PR shows each view it changes on purpose as before/after screenshots. A PR does not wait for a native check: from time to time one session walks through `main` on the emulator and files what it finds as issues. Only one session uses the emulator at a time.
Add mobile dependencies with `pnpm exec expo install <pkg>` in `apps/mobile`, so they match the Expo SDK.

## Checks

`nix develop` (or direnv) provides Node and pnpm.
Vite+ (`vp`) runs everything: `vp check` formats, lints and type-checks, `vp test run` runs the tests, `vp run -r build` builds.
`firestore.rules` is tested against the Firestore emulator with `pnpm --filter @trainio/firebase rules` (Java from the flake); CI runs it as `rules`. Deploying them is `firebase deploy --only firestore:rules`, by hand.
CI runs these 3 on every PR. The pre-commit hook runs `vp staged`.
Start with `pnpm dev` (web) and `pnpm dev:mobile` (Expo Go). The phone app shows the page as last built: after a change in `apps/web`, run `pnpm page` in `apps/mobile`.
`nix develop .#android` adds the Android SDK and creates the emulator `trainio`: run `emulator -avd trainio`, then `pnpm dev:mobile` and press `a`. `CI=1` turns off Metro's file watching, so edits stop reaching the app.

## Taste

- Find the real constraint first, then the simplest model that makes the right behaviour unsurprising.
- Most result with least code. Prefer deletion over addition. Fix the root cause.
- Flat call hierarchy. No one-caller wrappers, no layers for hypothetical needs.
- One decision in one place. A new control reuses the existing ones (segmented control, sheet, caption) instead of a style of its own.
- Complexity sits at the edges (adapters, I/O); the core stays pure and the UI dumb.
- Every way in has a way out and a way to see it. A feature is done when every way to reach it works.
- Let types be inferred; annotate only boundaries. No `any`.
- React effects only sync with something outside React. Derive in render, act in handlers.
- Weigh runtime cost: data over the wire, long lists, animations that repaint all the time.
- Check library APIs against the installed version, not from memory.
- No comments unless the code cannot say it. No dead or commented-out code.
- Code, identifiers, commits, comments and docs in English. Numbers as digits.
- Docs stay short and hold only what the code cannot show.

## Tests

- Test what can break: logic, parsing, state, persistence, races. Not what types guarantee, copy text or wiring.
- Once, at the lowest layer that sees the fault. Extend an existing test before writing a new one.
- A logic bug gets a failing test first. A purely visual bug gets before/after screenshots in the PR.
- No sleeps, timeouts or retries in tests; wait for the state. A flaky test is fixed, not retried.

## Workflow

- Work is a GitHub issue. Plans, reports and todos become issues, not files.
- Work that can only happen later gets the label `later` and names its condition; work waiting on something outside the repo gets `blocked`.
- Each change in its own branch and git worktree off `origin/main`, never stacked on another open PR; commit after each step, stage files by name. Before opening a PR, `git diff --stat origin/main...HEAD` lists only files the issue needs.
- Everything reaches `main` through a PR (a ruleset requires it and a green `check`): `.github/pull_request_template.md` filled in, `Closes #<n>` per issue, squash merge.
- Commit subject: lowercase `area: what it does`.
- Toolchain and dependencies come from `flake.nix`.
- `.claude/skills/` has `review`, `ship`, `auto-ship`, `grilling` (`grill-me` calls it) and `frontend-design` (Anthropic, for every new screen); they follow this file.
