# legacy/AGENTS.md

The build-less PWA that GitHub Pages serves until `apps/web` replaces it (#44). Only fixes land here; new features go to the workspace. The root `AGENTS.md` holds for everything else.

- Load order is `index.html`. Every `js/*.js` is a classic script in one shared global scope: while loading, a file can only use what earlier files define. `css/*.css` load in the same way; later rules win.
- A new file goes into `index.html` (with `?v=`) and the README table; `tests/static.js` checks that every file loads.
- `npm test` in `legacy/` clicks through the app in Chromium, `BROWSER=webkit npm test` in WebKit, `ONLY=verlauf,tastatur npm test` runs single flows from `tests/e2e/`.
- A fix bumps the version with `python3 tools/release.py <version>` so browsers and the service worker load the new files. Pages publishes `legacy/` from `main` once both browsers pass.
- UI text in `legacy/` stays German.
