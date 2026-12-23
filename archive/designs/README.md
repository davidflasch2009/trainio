# Former designs

The app offers Pure (the default) and Schlicht. These designs were removed and are kept here so they can come back:

| Design | Stored id |
| --- | --- |
| Trainio (the former default) | `gymlog` |
| Liquid Glass | `glass` |
| Plakat | `plakat` |
| Tag & Nacht | `sky` |
| Balance (the default before Pure returned) | `balance` |
| Fokus | `fokus` |

Nothing here is built, linted, formatted or tested.

Balance and Fokus left later (#331): `web-css/balance-fokus.css` has their rules, `code/balance-fokus.ts` everything else. The rest of this page is about the first 4.

- `web-css/`: the web app's whole `apps/web/public/css/` as it was before the removal. Each design is a block of `[data-design="<id>"]` rules in `tokens.css` (colours, fonts, corners) and `designs.css` (component looks). A few single rules sit in `base.css`, `components.css`, `motion.css` and `heart-keypad.css`. Tag & Nacht also needs the `#sky` markup from the old `apps/web/index.html` (`code/web-index.html`), and Liquid Glass its wallpapers (`[data-wall]` in `tokens.css`).
- `code/`: the code that only these designs used.
  - `web-sky.tsx`: Tag & Nacht's sky, its settings and its line on Start.
  - `core-sky.ts` and `core-sky.test.ts`: sun times, phases and the moon.
  - `web-share.tsx`: the share image with Plakat's red band, Glass's lights and the sky.
  - `mobile-theme.ts`: the mobile Trainio palette.
  - `i18n-strings.ts`: their names, descriptions and settings texts in English and German.
- `archive/legacy/` still has all designs but Balance working, in its `css/` and `js/sky.js`.

To bring one back, add its id to `designs` in `packages/core/src/settings.ts`, copy its CSS blocks back into `apps/web/public/css/`, restore its `design.<id>` strings in `@trainio/core/i18n`, and add it to the parity matrix. Git history before the removal has the whole working state as well.
