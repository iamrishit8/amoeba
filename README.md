# amoeba

A codebase explainer that runs entirely in your browser (formerly imex, and C-Ray before that).

Drop in a file, a folder or a ZIP and get an interactive explanation of an unfamiliar codebase:
what it is, how it is organised, how requests and data flow, what is risky, and why it appears to be
built the way it is. **Everything runs in your browser. Your code never leaves your machine.**

One feature goes online: **GitHub Wrapped**, a year on GitHub as an animated story with its own music, saved as a video
or a picture (open it from the home page; "See an example" needs no network). Only when you press *Generate*, your browser
asks GitHub (`api.github.com` and `avatars.githubusercontent.com`, nothing else) for the public activity of the username
you typed. An optional read-only token adds GitHub's own calendar, reviews and private work: it stays in memory, is sent
only to `api.github.com` and is never saved; private repository names are hidden unless you switch them on. Nothing from a project you analyse is ever sent, and there is no amoeba server.

![Orientation: summary, size, and a treemap of the codebase](docs/screenshots/orientation.png)

![GitHub Wrapped: one slide of the built-in example, a year of activity as a heatmap](docs/screenshots/wrapped.png)

| | |
|---|---|
| ![System map: folders, files and the imports between them](docs/screenshots/map.png) | ![Dependencies: import loops and layering in a dependency matrix](docs/screenshots/deps.png) |
| ![Flows: request paths from route to data](docs/screenshots/flows.png) | ![Data model in the dark theme](docs/screenshots/data-dark.png) |

Every inferred fact says how sure it is (*resolved*, *heuristic* or *unresolved*) and links to the line it came from.
The home page has a complete manual: what each page is for, how to read it, and what every term means.

## Run

```bash
npm install
npm run dev          # http://localhost:5173
```

## Build a static site

```bash
npm run build        # outputs dist/: deploy it to any static host
npm run preview
```

[docs/DEPLOY.md](docs/DEPLOY.md) covers hosting: HTTPS, caching, and two Content-Security-Policies that the test suite
verifies. The default lets the browser contact only your own origin and the two GitHub hosts Wrapped uses; "Wrapped off"
(`connect-src 'self'`) makes the browser itself block every request to another origin.

## Test

```bash
npm test             # unit + integration (Vitest)
npm run test:e2e     # end-to-end in Chromium (needs: npx playwright install chromium)
BROWSERS=all npm run test:e2e   # the same suite in Chromium, Firefox and WebKit (npx playwright install)
```

Benchmarks (opt-in, numbers in [docs/QUALITY.md](docs/QUALITY.md)): `npm run bench:scale` (up to 100 000 files),
`npm run bench:git` (git history), `PERF=1 npx playwright test u3-perf` (frame times),
`SHOTS=1 npx playwright test docs-screenshots` (regenerates the README screenshots).

## Documentation

| Doc | What's in it |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Working rules for this repo; read first |
| [docs/TODO.md](docs/TODO.md) | Roadmap, current milestone, remaining tasks |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every design decision and why |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modules, layers, analysis model, worker protocol |
| [docs/FLOWS.md](docs/FLOWS.md) | Runtime flows (analyse, re-analyse, export, history, offline) |
| [docs/CONVENTIONS.md](docs/CONVENTIONS.md) | Code style, UI system, code review checklist |
| [docs/DEFINITION_OF_DONE.md](docs/DEFINITION_OF_DONE.md) | What "complete" means for a task or milestone |
| [docs/QUALITY.md](docs/QUALITY.md) | Benchmarks and known limitations |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Hosting the static build, caching, security headers |
