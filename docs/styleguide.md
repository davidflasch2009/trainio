# Styleguide

Trainio looks exactly like the PWA in `legacy/`, pixel for pixel. That look is not redesigned; it is carried over.

## Web

- `apps/web/public/css/` holds the PWA's style sheets byte for byte, linked in the PWA's order without any build step touching them (Vite's CSS pipeline rewrote colors, e.g. `rgba(…, .04)` to `#…0a`, which moved pixels). Changing a rule there changes both apps' look; do it in `legacy/css/` too while `legacy/` is live.
- Components render the PWA's markup: same elements, classes, inline styles and text. Text that follows an icon is one text node (``{` ${label}`}``), as in the PWA; split text nodes kern differently.
- Every UI string comes from `@trainio/core/i18n`; the German texts are the PWA's own.
- `pnpm --filter @trainio/web parity` renders the PWA and the web app with the same data and a frozen clock and compares every page at 390 px (touch) and 1280 px, light and dark, in every design the web app renders. A page is ported when it reports no differing pixel. Chromium runs with `--disable-partial-raster`: partial re-raster after the count-up animations otherwise shifts anti-aliasing on rounded corners by one color step, in both apps alike. Every ported design runs (`DESIGNS=pure,fokus` limits them; CI runs one job per design). `ONLY=start,exercise` limits the run to some steps, `PARALLEL=4` sets how many views are compared at once (default 8), `KEEP=1` also saves the web screenshots of matching views to `apps/web/parity/diff` (for pull requests). Settling waits for animations, images and stable canvas pixels, so charts are compared once drawn. A step after an in-place change (like checking off a set) sets `fresh`: legacy re-creates its nodes, React keeps them, and Chromium can keep the anti-aliasing they had mid-animation, so both apps repaint the tab and the open sheet from cloned nodes before the shot. Workout steps freeze the clock, so timers and the rest countdown stand still.

## Mobile

- `apps/mobile` is React Native (Expo Router): its own components, no web markup. It takes the PWA's look from the same tokens (`src/theme.ts` copies each design's colours and corner factor from `css/tokens.css`), the same icons (`@trainio/core/icons`) and the same strings.
- Layout follows the PWA's sizes (row heights, paddings, radii, font sizes) where React Native can express them; the tab bar is the native one.
- `vp run -r build` bundles the Android app (`expo export`); a native walk-through on the emulator happens from time to time, not per pull request.

## Scope

Three designs: Pure (the default), Fokus and Schlicht, on web and mobile. Any other stored design shows Pure. `legacy/` still offers its 7, so parity leaves out the design row of Mehr → Darstellung. The former designs (Trainio, Liquid Glass, Plakat, Tag & Nacht) are kept in `archive/designs/` for a later return.
