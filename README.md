# Trainio

Workout tracker, plan builder and progress tracker for strength training, with cardio and heart values.

Live: https://davidflasch2009.github.io/trainio/

> **License: all rights reserved.** The code is public to read, and the app may be used privately at the link above. Bugs and ideas are welcome as [issues](https://github.com/davidflasch2009/trainio/issues). Copying, changing, redistributing, self-hosting or commercial use only with permission, see [LICENSE](LICENSE).

The link serves the web app in [`apps/web`](apps/web/); the Android app comes from [`apps/mobile`](apps/mobile/), both on one shared core. The former PWA in [`legacy/`](legacy/) stays as the reference, and [`legacy/README.md`](legacy/README.md) describes every feature.

## Develop

`nix develop` (or direnv) provides Node and pnpm, then:

```sh
pnpm install
vp check      # format, lint, type-check
vp test run   # tests
pnpm dev      # web app
```

Rules for people and agents: [`AGENTS.md`](AGENTS.md). Terms: [`CONTEXT.md`](CONTEXT.md).
