# Architecture

amoeba (formerly imex, and C-Ray before that) is a **static site**. There is no backend: ingestion, parsing, analysis, persistence and export all
happen in the browser tab. The same analysis code also runs in Node for tests and benchmarks.

## Layers at a glance

```mermaid
flowchart LR
  subgraph Main["UI thread"]
    UI["React views<br/>src/ui"] --> Store["Zustand store<br/>src/store/store.ts"]
    Store --> Client["Worker RPC client<br/>src/workers/client.ts"]
    UI -. "cheap, on demand" .-> CoreUI["core helpers:<br/>impact · flow · mapview · report"]
  end
  subgraph Coord["Coordinator worker (analysis.worker.ts)"]
    Pipe["runPipeline<br/>src/core/pipeline.ts"] --> Stages["stages<br/>src/core/stages.ts"]
    Search["SearchIndex<br/>(MiniSearch)"]
  end
  subgraph Pool["Parse workers (pool.ts → parse.worker.ts)"]
    L1["scan + L1 tree-sitter"]
  end
  L2W["L2 worker<br/>(TypeScript compiler)"]
  DB[("IndexedDB<br/>src/db/db.ts")]
  Client <-->|"postMessage RPC<br/>protocol.ts"| Pipe
  Pipe --> Pool
  Stages --> L2W
  Pipe <--> DB
  Store <--> DB
```

## Directory map

| Path | Owns | Notes |
|---|---|---|
| `src/core/` | All analysis logic. **Isomorphic**: no DOM. | Runs in workers and in Node tests. |
| `src/core/types.ts` | The `Analysis` model and every shared type. | Bump `ANALYSIS_VERSION` on breaking shape changes. |
| `src/core/pipeline.ts` | `runPipeline`: ingest → per-file scan/L1 (cached) → L0 → plugged-in stages → snapshots. | Each stage wrapped in `time()`: failures become notices. |
| `src/core/stages.ts` | The ordered stage list (`defaultStages`) + `gitStage`. | Add new analysis here. |
| `src/core/ingest/` | Reading files/folders/ZIPs, ignore rules, binary/minified/generated detection, budgets. | Skips are recorded with a reason. A shared root folder is stripped, except for memory sources with `keepPaths` (git snapshots). |
| `src/core/packages.ts` | `workspacePackages`: package.json names + entry (`source`/`main`/`module`/`exports["."]`) for L1 and L2 resolution. | D31 |
| `src/core/l0/` | L0: languages, LOC, manifests, configs, docs, tech-stack detection. | No parsing needed. |
| `src/core/l1/` | L1: tree-sitter extraction (13 grammars) + heuristic import/call resolver. | Confidence `heuristic` unless proven. |
| `src/core/l2/tsgraph.ts` | L2: TypeScript compiler API program → exact defs/imports/refs for TS/JS. | Replaces L1 for those files (D13). |
| `src/core/graph.ts` | Stages `l1Stage`, `l2Stage`, `accuracyStage` (L1-vs-L2), `assembleStage`. | Builds `symbols / imports / refs`. |
| `src/core/detect/` | Framework detectors (Express, Fastify, Nest, Next, React, Django, Flask, FastAPI, Spring, Laravel, PHP pages, Rails, Go http, ASP.NET) + generic facts. | Regex/line scanners + symbol table (D15). |
| `src/core/flow.ts` | Request/flow tracer from an entry point. | Called by the UI on demand. |
| `src/core/schema.ts` | Data-model reconstruction from 11 ORM/DDL sources, ER → Mermaid, entity read/write map. | SQL via hand tokenizer (D3). |
| `src/core/deps.ts` | Cycles, coupling metrics, god modules, layering violations, packages. | |
| `src/core/health.ts`, `scan.ts` | Findings: size, complexity, nesting, clones, dead exports, TODOs, secrets, eval, SQL concat, TLS. | |
| `src/core/impact.ts` | Transitive dependents, affected entries/tests, risk score. | Called by the UI on demand. |
| `src/core/git/` | `analyze.ts`: history from an uploaded `.git` via isomorphic-git over an in-memory FS (`memfs.ts`): churn, authors, bus factor, co-change (+ `linked`, D29/D31), renames (D32, history merged under the current name), message types, snapshots (D30), hotspot findings. `diff.ts`: `diffSnapshots` for time-travel (no isomorphic-git import, so the UI and report can use it). `packcache.ts`: turns on isomorphic-git's pack object cache with a 48 MB LRU (D48). | Loaded lazily by `gitStage`. |
| `src/core/orientation.ts`, `roles.ts` | Summary, architecture-style guesses, "read these first", file roles. | Re-run after each phase. |
| `src/core/viz/` | Pure layout maths for the U3 pictures: `treemap.ts` (file tree + squarified layout), `matrix.ts` (DSM grouping, SCCs, ordering, cycle/violation cells), `calendar.ts` (commit days + author weeks), `scatter.ts` (hotspot map), `path.ts` (shortest import path), `radial.ts` (rings, circle), `er.ts` (ER card grid + clipped lines), `progress.ts` (pipeline phase → stepper step). | D37. Called by the UI on demand; bounded. |
| `src/core/decisions/` | `catalogue.ts`: one detector per decision kind (D40) over the finished analysis; `docs.ts`: ADR parser (Nygard + MADR) and README rationale finder; `index.ts`: `decisionsStage`. | `deep` stage after deps, health and git. |
| `src/core/onboarding/` | `index.ts`: reading path, first-week checklist, `onboardingStage`; `run.ts`: commands, env, ports, prerequisites from manifests/Dockerfile/Makefile/README; `glossary.ts`: domain terms. | D41. Needs file text, so it runs in the worker and is stored. |
| `src/core/report.ts` | Markdown / Notion pages / diagrams for export. | |
| `src/core/search.ts` | Symbol + full-text search index. | Built lazily in the coordinator. |
| `src/core/node-env.ts` | Node implementation of the pipeline environment (tests/bench). | |
| `src/core/wrapped/` | GitHub Wrapped (M13), pure and apart from the analysis: `input.ts` (username or profile link → login, with a plain reason when it cannot), `github.ts` (`fetchYear`: profile, repos, commits in date windows, PR/merged/issue counts, last year; `fetch` is passed in; copies of a commit in other repositories are removed, rate limits waited out, sample above `COMMIT_CAP`), `metrics.ts` (`computeMetrics`: every number of the story as a `Fact` with confidence and source), `summary.ts` (the table of numbers, formatted from the metrics), `persona.ts` (one of 12 personalities with the number behind it), `identity.ts` (seed from login + year; creature, world, palette), `story.ts` (slide choice, order, bar-aligned timeline), `score.ts` (genre, tempo, key, and the year as notes), `build.ts` (`buildWrapped`: metrics → persona, identity, story, score), `data/example.ts` (the invented year behind "See an example": `WrappedData` built in code and run through `computeMetrics`, so it needs no request and is never stored), `data/` (slides, word lists, palettes, personalities, worlds and other values the owner may change), `types.ts` (`WrappedData`, `WrappedError`). | D51, D54 Token mode: `graphql.ts` (the two queries and how answers are read; D61), `parseToken` / `scrub` in `input.ts`, `privacy.ts` (`redact`: private repository names out of the metrics; D62). |
| `src/ui/wrapped/synth.ts` | The instruments and the mix (D56): `perform(ctx, score, story, destination, from, at)` → `{ scheduleUntil, stop }` for a live or offline audio context. Oscillators and seeded noise only, no samples. Chain: drums, and bass/chords/lead pushed down by the kick, with echo and room → high-pass → compressor → trim → ceiling → fades. Sounds per genre are data in `data/genres.ts`. | M13 |
| `src/ui/wrapped/render.ts` | `renderScore`: the whole story as a stereo `AudioBuffer` at 48 kHz through the same synth (`OfflineAudioContext`, main thread only). `scripts/wrapped-audio.mjs <dir> [user]` writes a WAV per genre and prints levels, using `tests/audio-measure.ts`. | M13 |
| `src/core/wrapped/draw/`, `content.ts` | The story renderer (D52), pure and DOM-free. `frame.ts`: `drawFrame(ctx, wrapped, t, { avatar?, still? })`, `settledTime`, `slideIndexAt`; wipe transition and footer. `slides.ts` maps each slide to its drawing (`opening.ts`, `numbers.ts`, `habits.ts`, `work.ts`, `beyond.ts`, `finale.ts`); `scene.ts` (per-slide clock, tones, entrances), `text.ts` (fit, wrap, cut between graphemes), `creature.ts`, `worlds.ts` (the six moving backgrounds, settings in `data/worlds.ts`), `common.ts`. `content.ts`: the words and numbers of each slide (`slideContent`, `slideText` for the DOM mirror). Looks and wording are data: `data/look.ts`, `data/copy.ts`, `data/worlds.ts`. | D52 |
| `src/net/github.ts` | The only door to another origin (D51): `githubFetch` (https, `api.github.com` and `avatars.githubusercontent.com` only, no cookies or referrer; tells offline from blocked by CSP), `API_ROOT`, `avatarSrc`. | `m13-net.test.ts` fails if another file makes a network call or names another origin. |
| `src/workers/` | `analysis.worker.ts` (coordinator), `pool.ts` + `parse.worker.ts` (parsing), `l2.worker.ts`, `protocol.ts`, `client.ts`. | |
| `src/db/db.ts` | IndexedDB stores: `projects`, `analyses`, `sources`, `cache`, `settings`, `handles`. | Retention + quota handling. |
| `src/store/store.ts` | Single Zustand store: app status, settings, current analysis, tab, source panel, cross-view focus. | |
| `src/ui/` | React views (one per tab), `kit.tsx` (shared components, `PageGroup` context, `listKeys`), `Graph.tsx` (Cytoscape + zoom/legend/minimap/export overlays, colours from tokens, D35; motion, highlight, travelling dot and locate pulse, D38), `Mermaid.tsx` (base theme from tokens), `SourcePanel.tsx`, `motion.ts` (reduced-motion check, View Transitions, count-up; D36), `icons.ts` (lucide icon per tab), `Logo.tsx`, `sample.ts` (bundled sample project, lazy chunk), `markdown.ts` (report Markdown → HTML: raw HTML escaped, unsafe URL schemes dropped; DOM-free, unit-tested). `viz/` holds the SVG pictures (Treemap, Breakdown, Matrix, HotspotMap, Calendar, …) and `viz/common.ts` (`useWidth`, `tipAt`, `fit`). `useWorkerQuery.ts`: runs a worker request when its inputs change and drops stale replies (D47). | |
| `scripts/copy-assets.mjs` | Copies grammar WASMs + TS lib `.d.ts` into `public/` (pre-dev/build/install). | Generated, git-ignored. |
| `scripts/synthetic.mjs`, `gen-synthetic.mjs` | Deterministic synthetic project generator (`generateSynthetic(n)`; `npm run gen:synthetic -- 10000 [out.zip]`). Shared by `tests/bench/scale.test.ts` (`npm run bench:scale`: time per phase + peak memory in Node) and `tests/e2e/u3-perf.spec.ts` (opt-in `PERF=1`: frame times in Chromium). | Numbers in QUALITY.md. M12 extends the sizes. |
| `scripts/gen-git-history.mjs` | `npm run gen:git-history -- <files> <commits> [dir]`: a synthetic repository with a long, packed history for `npm run bench:git` (M12). Uses the git CLI, writes only inside `<dir>`. | Numbers in QUALITY.md. |
| `scripts/contrast-audit.mjs` | `npm run audit:contrast`: WCAG ratios of the token pairs in `src/index.css`, both themes (D34). | Exits 1 below AA. |
| `vite.config.ts` | Build + `offlinePlugin` that generates `sw.js` precaching all assets. | |
| `public/theme-boot.js` | Applies the saved theme before first paint (classic blocking script, kept out of `index.html` for a strict CSP). | D49 |
| `playwright.config.ts` | Chromium always; Firefox and WebKit with `BROWSERS=all` (or `firefox` / `webkit`). | M12 |
| `src/ui/DecisionsView.tsx`, `OnboardingView.tsx` | Decisions (list + detail: evidence, why, how it holds up, trade-offs) and Onboarding (checklist with local ticks, reading path, how to run, glossary). | M10 |
| `src/ui/HeroGraph.tsx`, `illustrations.tsx` | The Home hero picture (a graph that assembles once; decorative, token colours) and the four empty-state illustrations (`Empty art="history" | "data" | "entries" | "findings"`). `Logo.tsx` is an amoeba: a blob body (`.logo-b`) and nucleus (`.logo-a`) that drift on hover and while `busy` (CSS, off under reduced motion; D50). `Graph.tsx` has `LARGE_GRAPH_NODES` (texture + hidden edges while panning, no opacity transition, light focus that outlines the neighbourhood and changes nothing else; D43, D47). `core/mapview.ts` caps a folder at `wideLimit` children plus one `kind: 'more'` node and exposes `visibleOf` (file → visible node). | D43, D47 |
| `src/ui/wrapped/WrappedPage.tsx` | The Wrapped page: form, what will be requested, progress with countdown, Cancel / Show me what you have, messages, the table, the story in words (personality, palette, world, music, slides, melody) and the saved stories (Open, Delete). Lazy chunk, shown when the address ends in `#wrapped`; the header pill says it goes online. | M13 |
| `src/ui/WrappedCard.tsx` | The Home card that links to `#wrapped`: a dark panel in a story palette with three small SVG slides. Part of the Home bundle, so it imports only the palette data. | M13 |
| `src/ui/help/` | The Home help manual (U4). `content.ts` is plain data: `SECTIONS`, `QUICK_START`, `ROUTES`, one `PAGES` entry per tab (shows / question / use / read / how sure / limits / controls / worked example), `TERMS`, `SHORTCUTS`, `LIMITS`, and `CONFIDENCE_HELP` (the one wording of the three confidence levels, also used by `ConfBadge` in `kit.tsx`). A worked example is a list of `Action`s by `data-testid` plus `checks`, replayed by `tests/e2e/u4-manual.spec.ts`. `HelpManual.tsx` renders it on Home: a section bar below 1100 px or a contents column with scroll-spy above, collapsible page entries (`<details>`), filterable terms, and `Schematics.tsx` (eight drawn SVG pictures from the tokens). `tests/unit/u4-manual.test.ts` keeps it in step with `TABS`, the UI's test ids and the thresholds in the code. | D42 |
| `tests/` | `unit/` (Vitest, Node), `e2e/` (Playwright), `bench/`, `fixtures/` (6 planted-truth projects + `git-history` + `git-moves` ground truth + `wrapped-*` invented GitHub users), `wrapped-mock.ts` (a pretend api.github.com; no test calls the real one), `git-fixture.ts` (builds the git-history and git-moves repos at test time, D28). | |

## Analysis model

`Analysis` (in `types.ts`) is one serialisable object per project. Key fields:
`files`, `skipped`, `coverage`, `l0`, `symbols`, `imports`, `refs`, `frameworks`, `routes`, `entries`, `facts`,
`schema`, `deps`, `findings`, `git` (`GitResult` or `null`; `gitMessage` says why it is null), `decisions` (M10), `onboarding` (M10, optional: absent before `ANALYSIS_VERSION` 2), `orientation`, `notices`, `timings`, `stage`.

`stage` moves `l0 → graph → done`; the UI renders whatever is available (progressive snapshots).

### Analysis tiers and confidence

| Tier | Source | Confidence |
|---|---|---|
| L0 | File names, manifests, configs, text scan | `resolved` for declared facts, `heuristic` for inferred |
| L1 | tree-sitter syntax trees (all 13 languages) + name-based resolver | `heuristic` |
| L2 | TypeScript compiler API + type checker (TS/JS only, ≤4000 files) | `resolved` |
| L0-git | `.git` objects via isomorphic-git | `resolved` (history facts) |

Anything that cannot be determined statically is recorded as `unresolved`, never guessed.

## Stage order (`defaultStages`)

`graph` phase: `l1Stage` → `l2Stage` + `accuracyStage` (browser/with L2) → `assembleStage` → `detectStage` → `schemaStage` → `depsStage` → `healthStage`
`deep` phase: `schemaStage` → `depsStage` → `healthStage` → `gitStage` → `decisionsStage` → `onboardingStage` (decisions and onboarding cite what the earlier ones found, so they come last)

(The `phase` field decides which snapshot a stage's output appears in.) Adding a stage = implement `Stage` and insert
it in `defaultStages`; it gets timing, error isolation and progress for free.

## Worker protocol (`protocol.ts`)

Requests: `analyze`, `reanalyze`, `open`, `source`, `search`, `occurrences`, `exportJson`, `close`, and the derived
views too slow for the UI thread on big projects: `dsm` (dependency matrix, cached per analysis) and `sections`
(export report sections) (D47). The UI reads them with `useWorkerQuery` (`src/ui/useWorkerQuery.ts`).
Events streamed back during a request: `progress`, `snapshot`. One `progress` event right after scanning carries
`tiles` (one language per file, sampled to ≤ 400) for the progress file wall; later events omit it and the store
keeps the last `tiles`. Errors carry `userFacing` so the UI can show them as-is.
Cancel = terminate the coordinator worker (the client re-creates it). The coordinator also posts a heartbeat
(`{ id: 0, kind: 'alive' }`, every 2 s); while a call is pending the client fails it after 30 s without any message (D49).

## UI shell

`App` (56 px top bar: logo, project crumb, privacy pill, theme; banners) → `Home` (hero, drop zone, sample project,
feature strip, settings, stored projects) or `ProjectView` (grouped side nav with icons, an icon rail below 900 px;
current view wrapped in `PageGroup` so `Page` shows the group as its eyebrow; `SourcePanel`, an overlay below
1100 px). `ProjectView` also owns the `/` shortcut (focus `[data-search-focus]` or open Search). Tabs are declared in `TABS` in `ProjectView.tsx` with a `group` (Understand: Orientation, Onboarding, System map, Flows, Data, Decisions · Assess · Explore · Share; History
sits in Assess after Impact);
`projectOnly` tabs are hidden in File Mode. A single `.nav-pill` element slides behind the current nav item;
the view area is the View Transition target (`view-transition-name: view`, D36). `ProgressPanel` shows a stepper
mapped from pipeline phase names (`src/core/viz/progress.ts`) and, before the first snapshot, the file wall. Views read `analysis` from the store; cross-view navigation uses
`setTab(tab, focus)`.

## Persistence

Per project: metadata, the `Analysis`, sources (chunked; dropped first when quota is hit), and the per-file parse
cache keyed by content hash (incremental re-analysis). Project id = hash of the name (D5). Retention: 1d/7d/30d/forever.
Theme is in `localStorage` under `amoeba-theme` (D11, D33). The IndexedDB name is still `c-ray` (D33).

## GitHub Wrapped: from data to story (M13)

```
WrappedData ── computeMetrics(data, now) ──► Metrics ── buildWrapped(metrics) ──► { persona, identity, story, score } | null
```

- `Metrics` is the only thing stored: IndexedDB `wrapped` store (database version 2), key `login:year`, record
  `{ key, savedAt, metrics }`. Everything else is rebuilt from it, so it is identical on every reopen. Bump
  `METRICS_VERSION` when its shape changes: older records are then not listed.
- `buildWrapped` is `null` for an empty year: there is no story to play.
- What the player (phase 3) gets: `story.slides[]` (`id`, `start` / `duration` in seconds, `bar` / `bars`, `drop`),
  `story.seconds`, `story.bpm`; `identity` (`palette` colours, `world`, `creature`: 12 lobes, nucleus, texture, phase,
  wobble); `persona`; the slide numbers from `metrics`. `score.notes` are in beats (60 / bpm seconds).
- Slide data is only there when the slide is: a slide listed in the story has its metric. Parts of one slide may still be
  `null` (for example reviews on the pull request slide, which need a token; `newRepos.mostStarred`;
  `messages.latestNight`), and `drawFrame` must leave those parts out rather than show zero.
- The profile picture: `metrics.avatarUrl`, loaded only for a freshly generated story, through `avatarSrc` with
  `crossOrigin="anonymous"` (needed to keep the canvas exportable). A reopened story has none: draw the creature or
  initials instead. Saving the picture's bytes at Generate time would change that; not done yet.

### Drawing the story (phase 3)

- The stage is 1080 × 1920 units; the caller scales the context. `drawFrame` reads nothing but its arguments: no
  clock, random numbers or DOM, so the player, a worker with `OffscreenCanvas` and the image cards share it.
- The caller loads the fonts first (`data/look.ts`: Google Sans Variable 400–700, Geist Mono 400–500). In a worker
  that means `FontFace` + `self.fonts.add` with the bundled woff2 files. Other scripts use the system's fonts.
- `avatar` is a loaded `CanvasImageSource`; without it the creature shows initials. `still` draws each slide in its
  finished state with no wipe (reduced motion). `settledTime(w, i)` is the moment for an image card.
- The top 170 units are left free for the player's progress bar; the story draws none itself.
- `node scripts/wrapped-sheets.mjs <dir> [slides|edge|worlds|palettes|motion]` writes PNG contact sheets from the
  invented users, to look at frames.
- Contrast: `toneOf` derives a slide's colours from a palette, and `VEIL` (`data/look.ts`) paints the background back
  over the scenery. Check a change with `wrapped-sheets.mjs <dir> contrast` (QUALITY.md). A wipe costs two slide paints.
- `drawFrame` draws no progress bar and handles no input: that is the player's job.

### The player (phase 3)

- `ui/wrapped/Player.tsx`: a modal `<dialog>` with a 9:16 stage, opened by `WrappedPage` as soon as a story exists
  (and by "Play the story"). The canvas is redrawn when the time or size changes, at up to 2× pixel density; DOM
  progress segments are updated in the same frame without a React render. `data-slide`, `data-playing`, `data-ended`
  on the dialog and `data-frames` / `data-mean` / `data-worst` (ms inside `drawFrame`) on the canvas are test hooks.
- `core/wrapped/clock.ts`: the player only ever asks a `Clock` (`time`, `playing`, `play`, `pause`, `seek`) what
  time it is. `createClock` runs on the page's time; `createAudioClock` runs on a `Transport` (the sound) and shows the
  moment being heard (context time minus output latency).
- `ui/wrapped/sound.ts` (`createSound`): the `AudioContext`, the volume and the audio clock, which starts a
  `synth.perform` at each play or seek and hands it notes 0.6 s ahead. The player begins on the silent clock and moves
  to the audio clock (same moment, same state) only while the context is `running`, and back if it is interrupted, so
  pictures never wait for sound. Muting turns the gain to 0; a story opened muted makes no audio context at all.
  `data-sound` is `on`, `off` or `blocked` ("Tap for sound" is shown). Stored: `amoeba.wrapped.muted`,
  `amoeba.wrapped.volume`. With reduced motion sound is off until turned on, plays by itself from the start of the
  story while the slides stay still, and the stored choice is left alone.
- The avatar is loaded by `loadAvatar` in `net/github.ts`, CORS-clean so the canvas can be exported (phase 5).
- `slideText` fills a polite live region for the current slide and the "view as list" panel. With reduced motion the
  clock never runs: `drawFrame` gets `still`, and slides are advanced by hand.
- `renderScore(wrapped)` gives the whole soundtrack (48 kHz stereo, full volume whatever the player's setting,
  exactly `story.seconds` long). It takes 1 to 4 s and cannot be stopped once started. Video frames are `drawFrame` at
  `n / 30` for `n < round(story.seconds * 30)`.
- Cards: `core/wrapped/draw/card.ts` (`drawCard`, `CARDS`, `fileName`) draws the story and square cards on any context;
  `ui/wrapped/files.ts` turns them into PNG files, downloads them and opens the share sheet (`navigator.share`, only
  where `canShare` takes the file; the story card is made as the story ends so that sharing follows the click at once); `ui/wrapped/SavePanel.tsx` is the end card's
  "Save image" screen. `node scripts/wrapped-sheets.mjs <dir> cards` writes them from the invented users.
- Video (D58): `core/wrapped/video.ts` (size, rate, the two formats, `pickFormat`), `ui/wrapped/export.ts` (loaded on
  demand: probe, `renderScore`, fonts, avatar bitmap, progress, cancel) and `workers/wrapped-export.worker.ts`
  (protocol in `wrapped-export.protocol.ts`: `probe` → `format`; `encode` → `progress`…, then `done` or `error`).
  The save screen shows the step, the percentage and an estimate of the time left, and has Cancel.
- Under the strict policy in DEPLOY.md the profile picture needs `img-src https://avatars.githubusercontent.com` as
  well as `connect-src https://api.github.com`. mediabunny can start `blob:` workers for features the export does not
  use; `worker-src 'self'` is enough for the export (tested).
- Input: tap the left third for back, elsewhere for next; hold to pause; ←/→, Space, M, F, Esc. A hidden tab pauses. On the volume slider the arrows change the volume.
