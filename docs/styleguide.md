# Styleguide

Trainio keeps the look of the former PWA (`archive/legacy/`) it was ported from pixel for pixel. The web app is the original: a look changes there on purpose, never as a side effect.

## Web

- `apps/web/public/css/` holds the style sheets, linked in order without any build step touching them (Vite's CSS pipeline rewrote colors, e.g. `rgba(…, .04)` to `#…0a`, which moved pixels).
- Text that follows an icon is one text node (``{` ${label}`}``); split text nodes kern differently.
- Every UI string comes from `@trainio/core/i18n`.
- `pnpm --filter @trainio/web parity` builds `main` (`BASE_REF` picks another ref) next to the working tree, renders both with the same data (`parity/seed.json`) and a frozen clock and compares every page at 390 px (touch) and 1280 px, light and dark, in every design. A view that differs is either the change on purpose, shown in the PR as before/after, or a bug. A step that only the working tree can reach (a new feature) passes once it gets there. Chromium runs with `--disable-partial-raster`: partial re-raster after the count-up animations otherwise shifts anti-aliasing on rounded corners by one color step. Every design runs (`DESIGNS=pure` limits them; CI runs one job per design). `ONLY=start,exercise` limits the run to some steps, `PARALLEL=4` sets how many views are compared at once (default: one per CPU core; CI uses 8), `KEEP=1` also saves the screenshots of matching views to `apps/web/parity/diff` (for pull requests); a differing view leaves `-base`, `-web` and `-diff` images there. Settling waits for animations, images and stable canvas pixels, so charts are compared once drawn. A step after an in-place change (like checking off a set) sets `fresh`: React keeps its nodes, and Chromium can keep the anti-aliasing they had mid-animation, which varies from run to run, so both builds repaint the tab and the open sheet from cloned nodes before the shot. Workout steps freeze the clock, so timers and the rest countdown stand still.

## Phone app

- `apps/mobile` shows the web app itself, so every page looks exactly like it. A look that should differ on the phone is decided in `apps/web`, never in the shell.
- The page draws under the system bars. Android gets the insets from the shell in place of `env(safe-area-inset-*)`; the status bar follows the page’s `theme-color`.
- The back button closes what is on top, then the page, then goes to the start tab, then leaves the app.
- `vp run -r build` bundles the Android app (`expo export`); a walk-through on the emulator happens from time to time, not per pull request.

## Scope

Two designs: Pure (the default) and Schlicht, everywhere. Any other stored design shows Pure. The former designs (Trainio, Liquid Glass, Plakat, Tag & Nacht, Balance, Fokus) are kept in `archive/designs/` for a later return.
