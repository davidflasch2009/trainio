# Styleguide

Trainio keeps the look of the former PWA (`archive/legacy/`) it was ported from pixel for pixel. The web app is now the original: a look changes there on purpose, never as a side effect.

## Web

- `apps/web/public/css/` holds the style sheets, linked in order without any build step touching them (Vite's CSS pipeline rewrote colors, e.g. `rgba(…, .04)` to `#…0a`, which moved pixels).
- Text that follows an icon is one text node (``{` ${label}`}``); split text nodes kern differently.
- Every UI string comes from `@trainio/core/i18n`.
- `pnpm --filter @trainio/web parity` builds `main` (`BASE_REF` picks another ref) next to the working tree, renders both with the same data (`parity/seed.json`) and a frozen clock and compares every page at 390 px (touch) and 1280 px, light and dark, in every design. A view that differs is either the change on purpose, shown in the PR as before/after, or a bug. A step that only the working tree can reach (a new feature) passes once it gets there. Chromium runs with `--disable-partial-raster`: partial re-raster after the count-up animations otherwise shifts anti-aliasing on rounded corners by one color step. Every design runs (`DESIGNS=pure,fokus` limits them; CI runs one job per design). `ONLY=start,exercise` limits the run to some steps, `PARALLEL=4` sets how many views are compared at once (default: one per CPU core; CI uses 8), `KEEP=1` also saves the screenshots of matching views to `apps/web/parity/diff` (for pull requests); a differing view leaves `-base`, `-web` and `-diff` images there. Settling waits for animations, images and stable canvas pixels, so charts are compared once drawn. A step after an in-place change (like checking off a set) sets `fresh`: React keeps its nodes, and Chromium can keep the anti-aliasing they had mid-animation, which varies from run to run, so both builds repaint the tab and the open sheet from cloned nodes before the shot. Workout steps freeze the clock, so timers and the rest countdown stand still.

## Mobile

- `apps/mobile` is React Native (Expo Router): its own components, no web markup. It takes the web app's look from the same tokens (`src/theme.ts` copies each design's colours and corner factor from `css/tokens.css`), the same icons (`@trainio/core/icons`) and the same strings.
- Layout follows the web app's sizes (row heights, paddings, radii, font sizes) where React Native can express them; the tab bar is the native one.
- `vp run -r build` bundles the Android app (`expo export`); a native walk-through on the emulator happens from time to time, not per pull request.

## Scope

Four designs: Balance (the default; the Pure layout in black and white), Pure, Fokus and Schlicht, on web and mobile. Any other stored design shows Balance. The former designs (Trainio, Liquid Glass, Plakat, Tag & Nacht) are kept in `archive/designs/` for a later return.
