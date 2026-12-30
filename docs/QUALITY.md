# Quality: benchmarks and known limitations

Measured numbers and honest limitations. Every milestone adds its own limitations here (Definition of Done §5).

## Benchmarks

### L1 (tree-sitter, heuristic) vs L2 (TypeScript compiler, exact)

`npm run bench:l1l2`: L1 edges are scored against L2 edges on the TS/JS fixtures
(results are written to `tests/bench/l1-vs-l2.results.json`). The same measurement
runs on every analysed project that contains TS/JS and is shown on the Orientation page.

| Fixture | Import precision | Import recall | Call precision | Call recall | Import edges | Call edges |
|---|---|---|---|---|---|---|
| express-mongoose (CommonJS) | 100.0% | 100.0% | 84.6% | 100.0% | 22 | 11 |
| nestjs-prisma | 100.0% | 100.0% | 83.3% | 100.0% | 22 | 10 |
| monorepo | 95.3% | 100.0% | 90.0% | 69.2% | 41 | 26 |
| **All** | **97.7%** | **100.0%** | **86.7%** | **83.0%** | 85 | 47 |

How to read it: L1 import edges are nearly exact because they share the module resolver. L1 call edges are right
about 87% of the time and find about 83% of real calls; most misses are calls through re-exports and JSX usage
across packages. The fixtures are small, so treat these numbers as indicative and expect lower call recall on
heavily dynamic code.

### Impact analysis vs. real compiler breakages

`tests/unit/m6-impact.test.ts` mutates four signatures/types in a copy of the monorepo fixture, runs
`tsc`, and compares the files that really fail to compile with the predicted dependents
(results in `tests/bench/impact.results.json`).

| Prediction set | Recall | Precision |
|---|---|---|
| Transitive dependents (what the Impact view lists) | 100% | 37.5% |
| Direct dependents only (distance 1) | 88.9% | 100% |

How to read it: nothing that broke was missed. Precision is low on purpose: the transitive set is the
*behavioural* blast radius (callers of callers), while a signature change only breaks compilation at direct use
sites. The view groups dependents by distance so the direct ones are easy to spot.

### Git history on real repositories

`GIT_REPO=/path/to/clone [GIT_COMMITS=500] npm run bench:git` runs the full pipeline (L2 off) on a real clone with
packfiles; results in `tests/bench/git-real.results.json`. Measured 2026-11-19 on an Apple-silicon laptop, Node, one run each.

| Repo | Files | `.git` | Commits | Git stage | Whole pipeline | Peak heap | Peak array buffers | Peak RSS |
|---|---|---|---|---|---|---|---|---|
| expressjs/express | 216 | 11.5 MB | 500 of 6,186 | 1.7 s | 2.0 s | 136 MB | 133 MB | 765 MB |
| expressjs/express | 216 | 11.5 MB | 2,000 of 6,186 | 3.7 s | 4.1 s | 203 MB | 156 MB | 708 MB |
| fastify/fastify | 389 | 12.4 MB | 500 of 4,931 | 4.2 s | 5.3 s | 174 MB | 106 MB | 851 MB |

| Repo (commits) | Co-change pairs | Hidden coupling | …with a `.d.ts` | …test ↔ code | Renames found |
|---|---|---|---|---|---|
| express (500) | 24 | 3 | 0 | 3 | 2 |
| express (2,000) | 103 | 49 | 0 | 3 | 11 |
| fastify (500) | 97 | 43 (was 55) | 28 | 7 (was 25) | 27 |

How to read it:
- **Memory.** Peak RSS is mostly not the git stage. The same fastify run with git off already peaks at ≈420 MB RSS
  (Node + vitest + tree-sitter WASM) but only 36 MB heap / 18 MB array buffers. With forced GC sampling the git stage
  *retains* ≈50 MB heap + ≈50–65 MB array buffers on fastify (the `.git` bytes, the loaded pack and its index, commit
  and churn tables) and nothing after the stage ends. The suspected unbounded cache (isomorphic-git's pack
  `offsetCache`) was measured empty on both repos; see D32. The earlier "0.5–0.8 GB" note was measuring the baseline.
- **Time.** One shared isomorphic-git `cache` across calls keeps packfile indexes parsed (8× faster on express than
  without it). Rename detection adds no measurable time (it reads blobs only for commits that add *and* delete files).
- **Co-change.** Resolving `require('..')` and self-imports through `package.json` `main`/`exports` and linking tests
  at any depth (D31) took fastify's test ↔ code false positives from 25 to 7. Most of what remains are hand-written
  `.d.ts` files that must change with their `.js` (genuine, D29). The 27 fastify renames are its `*.test-d.ts` →
  `*.tst.ts` migration; those files now keep their history, which is why the pair count went up.

### Colour contrast (U2, 2026-11-19)

`npm run audit:contrast` checks every token pair the UI renders, in both themes (results printed, exit 1 on failure).
All pairs pass WCAG AA. Lowest margins: light `--fg3` on the page 4.58:1 (tertiary text, labels); light
`--r-config` badge text on its tint 4.67:1; light `--r-int` graph dot 4.48:1 (non-text, needs 3:1). The mockup's
white-on-terracotta button text (3.1:1) and raw role colours as badge text (down to 3.3:1) failed and were changed (D34).

### Scale: 1 000 to 100 000 files (M12, 2026-12-01)

Synthetic JavaScript projects from `scripts/synthetic.mjs` (folders of 50 files, route → controller → service → model/util,
2 in-module imports per file plus a few across modules; same N gives the same files).
`SCALE=1 SCALE_SIZES=1000,10000,50000,100000 npm run bench:scale` writes `tests/bench/scale.results.json`. Node, one
process (parsing is not spread over workers here, unlike the browser), Apple-silicon laptop shared with other apps:

| Files | Total | Parse | L2 | Ingest | Peak RSS | Peak heap | Imports | Stored: analysis + sources + parse cache |
|---|---|---|---|---|---|---|---|---|
| 1 000 | 1.8 s | 0.4 s | 1.2 s | 0.04 s | 527 MB | 36 MB | 1 925 | 1.2 + 0.7 + 1.1 = **3 MB** |
| 10 000 | 6.9 s | 3.4 s | 3.0 s | 0.2 s | 558 MB | 161 MB | 19 089 | 9.1 + 6.5 + 10.6 = **26 MB** |
| 50 000 | 20.6 s | 14.6 s | 3.1 s | 0.9 s | 614 MB | 222 MB | 95 621 | 41.7 + 32.5 + 52.8 = **127 MB** |
| 100 000 | 38.7 s | 29.9 s | 3.1 s | 1.7 s | 968 MB | 260 MB | 190 795 | 82.4 + 64.9 + 105.6 = **253 MB** |

- Time grows linearly with files; parsing dominates from 10 000 files on. L2 stays ≈3 s because it is capped at 4 000
  files (`maxL2Files`; the one notice in each row above 1 000 says so).
- Stored size is the V8 structured-clone size of the three IndexedDB records a save writes (what Chromium stores).
  The incremental parse cache is the largest of the three; at 100 000 files the total is about a quarter of a GB, so the
  storage-full path (D46) is what most browsers will take for projects of that size.
- RSS is mostly the Node + tree-sitter baseline and is noisy; heap is what the analysis itself holds.
- In the browser (headless Chromium, nested parse workers) a 10 000-file ZIP is ready in 4–6 s and a 50 000-file ZIP
  in 13–16 s, from file selection to the end of the progress panel (`u3-perf.spec.ts`).

### Frame times on 10 000 and 50 000 files (U4, redone in M12, 2026-12-01)

`PERF=1 PERF_FILES=10000 npx playwright test u3-perf` (`tests/e2e/u3-perf.spec.ts`, results in
`tests/bench/u3-frames.results.json`). Headless Chromium paints in software and this machine was shared with other apps, so
treat the figures as pessimistic and noisy (± 30 ms between runs): each interaction runs 3 times and the median run is kept
(all three worst frames are in the JSON). Budget: no frame over 100 ms in steady state (D22). The map is expanded as far as
the 500-node budget allows: 498 nodes and 1 979 edges at 10 000 files, 498 / 1 659 at 50 000.

| Interaction (worst frame of the median run) | 10 000 files | 50 000 files |
|---|---|---|
| Pan the map (80 moves, there and back) | 16.8 ms | 16.8 ms |
| Zoom the map (12 wheel steps) | 16.8 ms | 16.8 ms |
| "Fit" (a one-off full repaint) | 50–83 ms | 50–67 ms |
| Focus a node (4 clicks) | 83–117 ms, 0–1 frames over 100 | 100–133 ms, 0–1 frames over 100 |
| Treemap drill 3 levels and back | 16.8 ms | 16.8 ms |

Opening each page once (longest main-thread task while it opens, 50 000 files): Orientation, Onboarding, Flows, Data,
Decisions, Impact, History, Search 0 ms; Symbols ≈ 60 ms; Health 55–98 ms; Dependencies 67–98 ms (was 134–179 ms); Export
64–68 ms (was 114–184 ms); **System map 98–141 ms**: Cytoscape's first layout of ≈ 250 nodes, still over budget, once per
visit.

What M12 changed and found (D47, D48):
- **The old "focus takes 0.8–1 s" was mostly the harness.** It clicked every 200 ms, so two clicks inside the same folder
  box were a double-tap, which collapses the folder (by design) and re-lays the graph. With 450 ms between clicks, the
  original fade-everything focus measured 100–150 ms (one frame over budget); the light focus for graphs over 200 nodes
  (outline the neighbourhood, touch nothing else) measures 83–117 ms. "Fit" is now measured on its own.
- **A folder wider than the node budget could not be opened.** At 50 000 files `src/` holds 1 000 module folders, so
  "Expand all" showed 3 nodes. A folder now shows at most 250 children (the biggest, expanded ones first) and a "+ N more"
  node for the rest. The budget loop is one pass instead of a full recount per collapsed folder.
- The dependency matrix and the export sections are computed in the worker. Before that, `buildDsm` took 94 ms and the
  report's architecture section 111 ms in Node at 50 000 files (more in the browser); both were also made cheaper
  (44 ms and ≈ 1 ms: paths are split once instead of per depth or per import).
- Long lists are capped, not virtualised: Impact shows 80 files per distance, skipped files 500, renamed files 500 (newly
  capped), risky files 40. Nothing renders an unbounded table.

### Git stage on a 6 000-file repository with a long history (M12, 2026-12-01)

`npm run gen:git-history -- 6000 1500 tests/bench/.synthetic/git-history` builds a synthetic repository (the synthetic
project plus 1 500 commits by 5 authors over two years: edits of 1–12 files, adds, deletes, moves, a whole-module change
every 50th commit, then `git gc --aggressive`; 4.6 MB packed). `GIT_REPO=… GIT_COMMITS=… npm run bench:git`:

| Commits read | Git stage before | Git stage after (D48) | Live heap peak (forced GC) | Retained after |
|---|---|---|---|---|
| 500 (default cap) | 12.9 s | 7.3 s | 101 → 105 MB | 39 MB |
| 1 500 (all) | 38.4 s | 17.0 s | | |

The cause was in isomorphic-git: a pack index loaded from an `.idx` file never caches delta-resolved objects, so every
tree read re-inflated its delta chain (≈ 25 ms per commit at 6 000 files). `src/core/git/packcache.ts` turns the cache on
with a 48 MB LRU per pack. Live heap does not change (the sampled peak heap without forced GC rises to 300–500 MB, which is
collectable garbage from the faster loop). A packed copy of the `git-history` fixture gives exactly the planted history and
the same commits, renames and snapshots as loose objects (`m12-scale.test.ts`). Still linear in commits: ≈ 11 ms per
commit at 6 000 files, so the 500-commit default keeps the stage under 10 s on repositories of this size.

### Test suite (2026-11-18)

See the latest count in TODO.md "Now"; all suites pass at every commit.

## Known limitations

### Parsing (M1–M3)
- ZIP reading: the streaming unzipper gets 16 KB slices. Before U4, a ZIP whose chunk held thousands of small entries
  failed with "Maximum call stack size exceeded" (found by the 1 500-file synthetic ZIP in Chromium; 4 000 entries in
  Node). Regression test in `m1-ingest-l0.test.ts`.
- Hostile and damaged ZIPs (M12, D46, `m12-robustness.test.ts`): an entry is stopped once it inflates past the per-file
  cap whatever its header says, but only at the end of the 16 KB input slice being inflated; deflate expands at most
  ≈1 032×, so the overshoot is ≤ ≈16.5 MB per entry (the test asserts it: a 64 MB bomb declared as 100 bytes is
  stopped within cap + 16.5 MB and skipped). The whole archive stops inflating after 2 × the analysis budget (+ 250 MB when history is on).
  A corrupt entry is skipped as `read-error`; a truncated archive keeps the entries before the cut. Encrypted or
  LZMA entries are skipped as `read-error` (fflate cannot unpack them).
- Text encodings: UTF-8 (with or without BOM), UTF-16 LE/BE with a BOM, and anything else as Windows-1252. A UTF-16
  file *without* a BOM looks binary (NUL bytes) and is skipped; Shift-JIS, GBK and other legacy multi-byte encodings
  are read as Windows-1252 and come out garbled (rare in code; comments and strings only).
- Storage full (M12): sources go first, then the analysis save is retried once; if even that fails the results stay on
  screen for the session with a notice. Covered in Node (fake IndexedDB) and in Chromium (DevTools quota override).
- TypeScript is pinned to 5.9 because TS 7 has no JS compiler API (D1). L2 covers TS/JS only and at most 4000 files
  (`maxL2Files`) within its time budget; the remaining files keep L1.
- SQL is handled by a hand-written tokenizer: DDL only (tables, columns, FKs, indexes), no queries or procedural SQL (D3).
- The WASM tree-sitter ignores `setTimeoutMicros`, so the per-file limit is enforced by chunked input (D12). A file
  cut off at the deadline is listed as timed out.
- L1 call recall is around 83% on TS fixtures and likely lower for dynamic languages (see benchmark above).

### Detection and flows (M4)
- Detectors are regex/line scanners (D15), so unusual formatting or metaprogramming can hide routes. Route paths that
  are not literals are recorded as `unresolved`.
- Flow tracing only follows statically visible calls. Dependency injection, event buses and reflection appear as
  dead ends.

### Dependencies, health, impact (M5–M6)
- Secrets, SQL-concat and clone findings are pattern-based and can be false positives (shown as `heuristic`).
- Dead-export detection only considers analysed files; exports used by tooling or external consumers show up as unused.
- Transitive impact over-approximates (precision 37.5%; see above).

### Schema (M7)
- Covers 11 ORM/DDL sources. Schemas built at runtime (dynamic models, migrations computed in code) are not reconstructed.

### Export (M8)
- PDF relies on the browser's print dialog; layout differs slightly between browsers.
- The Print button switches to the light theme while the dialog is open. Printing with Ctrl/Cmd+P in dark mode prints
  dark cards and diagrams on white paper.

### UI (U2)
- Folder labels in graphs sit centred above the box: Cytoscape can't place a compound node's label inside its top-left
  corner (the mockup's position).
- Graph labels are one font size: the subtitle line (role · size) can't be smaller or dimmer than the name.
- Canvas waits at most 1.5 s for Google Sans (Geist Mono before D39); on a very slow first load a graph may draw in the fallback monospace
  until it is rebuilt (e.g. filter change).
- Below 900 px the side nav is an icon rail (labels in tooltips); below 1100 px the source panel overlays the view.
  Phone widths are usable but not designed for (dense tables scroll).
- The System map fits the whole graph on first view. On small projects that is often below the zoom at which labels are
  drawn (fit zoom 0.2–0.6 on the fixtures and the sample, any fcose settings tried; labels need ≈ 0.52), so the first
  view shows unlabelled boxes until you zoom in. Unchanged since U3; a "readable fit" is an open owner question (TODO).

### Browsers (M12, 2026-12-02)

`BROWSERS=all npm run test:e2e` runs the whole suite in Playwright's Chromium, Firefox and WebKit (Safari's engine):
173 passed, 10 skipped (the opt-in frame-time and screenshot specs in each engine; the Chromium-only quota override and
File System Access tests in the other two).
`m12-browsers.spec.ts` covers folder picking both ways (File System Access in Chromium; the `<input webkitdirectory>`
fallback everywhere) and checks that the nested parse and L2 workers produce results; `m12-deploy.spec.ts` runs the app
under the recommended Content-Security-Policy in all three.

Found and fixed:
- **WebKit fires no `error` event for a dead worker**, so a worker killed for memory would leave the progress panel
  spinning forever. The coordinator now sends a heartbeat every 2 s and the client fails pending calls after 30 s of
  silence (D49).
- **WebKit ignored the manual's smooth scroll after a window resize** (both `scrollIntoView` and `scrollTo`): the links
  now jump when the scroll container has not moved after 250 ms.
- Test-only: handing a Cytoscape collection back from `page.evaluate` made Firefox's and WebKit's automation serialise
  the whole cyclic graph until it ran out of memory; `page.pdf` is Chromium-only.

Not covered: Playwright's WebKit is close to Safari but not Safari itself (no real Safari run was possible here); dragging
a folder onto the drop zone (`webkitGetAsEntry`) cannot be scripted in any engine and was checked only by hand in
earlier milestones; re-reading a stored project's folder without picking it again needs the File System Access API
(Chromium-based browsers only), elsewhere the stored copy of the sources is used.

Wrapped across the three engines (M13 6.3, 2026-12-30): every `m13-*` spec (story, keyboard and tap, live music,
offline render, image cards, video) passes in Chromium, Firefox and WebKit, and at 390 px wide in light and dark.
Differences found:
- Firefox has no AAC encoder, so it writes the WebM fallback (VP9 + Opus). It is much slower at it: about 60 s for the
  43 s story that Chromium and WebKit turn into MP4 in about 9 s (same machine, Playwright builds).
- Firefox cannot pause an `OfflineAudioContext`; `render.ts` then schedules the whole score at once. The one test that
  stops music in the middle of an offline render checks only the entry there.
- Where no video encoder exists the save screen says so and offers the pictures (tested by removing the encoders).
- Not covered: real Safari and a real phone (phase 8).

### Git (M9)
- Commit walk is capped (`maxGitCommits`, default 500, most recent first); at most 10 snapshots (4 on projects with
  more than 4000 files), each up to 40 MB of code. Snapshots use L1 (heuristic) parsing only, so module edges in
  time-travel are `heuristic`.
- Only first-parent diffs are used; merge commits count for authors and message types but not for churn or co-change.
- Renames: exact moves are always found; edited moves only when ≥ 50% of lines are shared, the extension is the same,
  both blobs are ≤ 512 KB, and the commit has at most 400 add×delete candidate pairs (D32). A rename inside a merge
  commit is not seen (first-parent diffs only), and a file split into two keeps history on at most one of them.
- Co-change ignores commits touching more than 25 code files (bulk reformatting, vendoring) and pairs seen fewer
  than 2 times (3 when more than 60 commits). Test↔test pairs are dropped. "Hidden coupling" can be a false positive
  for two code files linked only by an import path longer than 4 hops (D29), or when the link is dynamic
  (`require(variable)`, dependency injection). Tests count as linked at any depth (D31).
- Bus factor and ownership use the *main author* per file (most commits), not lines authored (no blame).
  Authors are grouped by email for the author list and by name for ownership; one person with two emails appears twice.
- If isomorphic-git cannot read the `.git` folder (missing objects, some shallow clones), history is disabled and the
  reason is shown (`gitMessage`). Verified on two real repos with packfiles (express, fastify) and a generated repo
  with loose objects and an annotated tag.
- Memory: the git stage holds the whole `.git` in memory (it is uploaded that way) plus ≈2–4× its size while walking;
  a multi-GB `.git` will not fit in a tab. Ingest caps `.git` at 250 MB.

### Visualisations (U3)
- Treemap: at most 5 000 cells; folders recurse up to 6 levels while a cell is at least 8 px; small siblings fold
  into one "N more" cell. File labels appear only on cells wide enough; the hover card always has the full path.
- Dependency matrix: type-only imports and tests are left out (as in the cycle list). Above 40 files it groups by
  folder, so a file-level cycle inside one folder shows on the diagonal, not as a pair. A module-level cycle can
  exist without a file-level one (A/x → B/y, B/z → A/w); it is outlined as a cycle too.
- Hotspot map: the "risky" cut-offs are relative (75th percentile), so every project has a risky corner unless
  values are flat; without `.git` the x axis is fan-in, not churn.
- Commit calendar: one year at most (older commits counted as "not shown"); days use the viewer's time zone.
- Graph motion (glide, marching ants, travelling dot) is off above 200 nodes. The System map often opens zoomed
  out far enough that node labels hide (`min-zoomed-font-size`), as before U3; zoom in or use the legend/hover.
- SVG export of the map is a Mermaid redraw of the current nodes and edges (layout differs from the canvas);
  PNG is exactly what is on screen.
- Large graphs (above 200 nodes): edges are hidden while panning/zooming and the canvas shows a texture, so very small
  details blink back in when you stop; focusing a node removes the unrelated edges (the nodes still fade). Focus on a
  500-node map is still slow in software painting (0.8–1 s worst frame, see Frame times above).
- Tests after U3 slices 1–3 (2026-11-19): 181 unit (+1 opt-in bench) and 34 e2e, all passing.
- Home manual and illustrations (U4): see "Help manual (U4)" below.

### Decisions and onboarding (M10)
- **Decisions are inferred, not recovered.** Each detector reads facts earlier stages found, so it inherits their
  limits (L1 routes are `heuristic`, dynamic route paths are listed as `unresolved`). "REST-style" is a judgement about
  HTTP routes, so that decision is `heuristic` even when every route is exact.
- **"Why" is only what the repo says.** An ADR's context, or the first README/docs sentence that mentions the
  technology *and* contains a cue such as "chose", "decided", "because", "instead of". A rationale written in other
  words, in a wiki, or in another language is missed, and the view then says the repository doesn't state why. A
  sentence can be a coincidence (a "because" sentence that happens to name the technology); it is quoted with its
  file and line so it can be checked. Docs scanned: README + up to 12 prose docs, each ≤ 200 KB.
- **Trade-offs are general knowledge** from the tech table (`src/core/l0/tech.ts`), shown as such; only ADR
  consequences are the team's words. amoeba does not check that code still follows an ADR; a superseded or deprecated
  status is surfaced as a warning.
- **Auth is the weakest detector.** It recognises auth-like middleware/guard names, auth dependencies (JWT, Passport,
  Spring Security, Devise, NextAuth) and Django's `django.contrib.auth`. Custom checks inside handlers, gateways and
  proxies are invisible, hence the `unresolved` "either open or not recognised" result; the "N of M routes pass
  through auth middleware" count only appears when at least one route has it (frameworks that don't expose per-route
  middleware would otherwise read as "0 of M").
- **Databases declared in config**: Prisma datasource, JDBC URLs in `application.*`, Django `ENGINE`, `mysqli_*`/PDO-mysql.
  The PHP match is `heuristic` (a MySQL driver, not proof of the server). Other config styles (Rails `database.yml`,
  `DATABASE_URL` strings, Docker Compose images) are not read yet.
- **Test strategy counts files by path convention** (`isTestPath`), so "no test files found" can be wrong when tests
  are excluded by ignore rules or live outside the analysed files; the text says so.
- **Run commands are copied or conventional, never executed.** Verbatim sources: manifest scripts, Makefile targets
  (`install|setup|run|dev|start|serve|test|build|lint|migrate`), README fenced blocks under headings containing
  install/setup/getting started/run/usage/development/build/test whose line starts with a known tool (npm, pip,
  docker, make, mvn, go, cargo, …). Conventional commands (`mvn spring-boot:run`, `python manage.py runserver`,
  `php -S localhost:8000`) are `heuristic`. The package manager comes from the lockfile the ingest step skipped, or
  `pnpm-workspace.yaml`; with neither it says `npm`. Not read: `.nvmrc`/`.tool-versions`, CI workflow steps,
  compose `environment:` blocks, `package.json` `engines` beyond `node`.
- **Environment variables**: names from every `.env*` file, example values from template files only (`example`,
  `sample`, `template`, `dist` in the name); a real `.env` is never copied (tested). Ports: Dockerfile `EXPOSE`,
  compose `ports:`, a numeric `PORT` in a template.
- **Glossary** is lexical: words in entity names, route paths, class/interface/type names and file names, split on case
  and punctuation, crudely singularised ("status", "address" kept), minus a stop list of plumbing words. It cannot tell
  that two words are synonyms and has no definitions beyond where the word is used; non-Latin identifiers pass through
  unsplit.
- **Reading path ranking** reuses the orientation "read first" score (centrality 45%, hops from an entry 35%, size 20%);
  it favours the middle of the import graph, so leaf utilities and generated code rank low on purpose.
- **Cost**: the two stages took 6 ms (decisions) and 28 ms (onboarding) on a synthetic 3 000-file project and
  < 5 ms on every fixture (total analysis 1.2 s for the 3 000 files), so they are not worth moving off the worker's
  critical path. Not measured on a large real repo with hundreds of docs.
- **Stale analyses**: a project stored before M10 (`version` 1) has no onboarding and no decisions until re-analysed;
  both views say so.
- **Typeface (D39)**: Google Sans is bundled (latin + latin-ext, 87 KB); text in other scripts falls back to the
  system font. The font is loaded with `font-display: swap`, so the first paint on a cold cache can use the fallback
  for a moment; canvas text (System map) waits up to 1.5 s for it. Geist Mono is still used for paths, code and labels.
- Tests after M10 (2026-11-20): 255 unit (+1 opt-in bench) and 40 e2e, all passing; planted truth for decisions and
  onboarding is in each fixture's `ground-truth.json` (written by hand from the fixture files). Writing it found two
  real gaps (databases declared only in config, and the git stage running after onboarding), both fixed.

### Help manual (U4)
- The manual is hand-written plain English, checked by tests only where it can be: every page has an entry, documented
  controls exist in the UI code, quoted thresholds match the code, and each worked example is replayed on the sample
  project (`u4-manual.spec.ts`). Prose about *how to read* a page ("healthy looks like…") is judgement, not tested.
- The History example on the sample shows the empty state, because the bundled sample has no `.git` folder. The
  History page's content is documented but not demonstrated by an example; its e2e is in `m9-history.spec.ts`.
- Drawn schematics illustrate the idea of each picture and carry no data; they are not kept in step with restyles
  except through the shared tokens.
- English only. The Terms filter matches the term, its aliases and its definition as plain substrings (no stemming).
- Tests after U4 (2026-11-20): 273 unit (+3 opt-in benches: l1-vs-l2, git-real, scale) and 52 e2e (+1 opt-in perf), all passing.

## GitHub Wrapped, what it cannot tell (M13)

- Without a token: public activity only, on default branches. Private work and reviews are missing, so totals differ from
  the GitHub profile page, and the calendar is rebuilt from commits, pull requests and issues.
- With a token (built 2026-12-31, D60–D62): the queries validate against GitHub's published schema and the tests use a
  pretend GitHub shaped after it. **Nothing has been tried with a real token** (8.3): what a fine-grained token may
  read, private commits in search, redirects and point limits are assumptions until then.
- A token reaches one owner's private repositories; `commitContributionsByRepository` lists at most 100 repositories and
  language sizes are each repository's 10 largest. Commit messages and hours still come from default branches only.
- Search counts a commit once per copy; fetched commits are de-duplicated (D54), but last year's figure cannot be.
- Above 3,000 commits the habit slides use a sample. Anonymous rate limits can make a busy year wait.
- Never run in real Safari or on a phone (phase 8).
- The Home card adds 2.2 KB gzipped to the first load (JS and CSS); the story itself is loaded only at `#wrapped`.

## GitHub Wrapped, contrast of the story (M13 3.5, 2026-12-30)

Measured with `node scripts/wrapped-sheets.mjs <dir> contrast`: before each piece of text is painted, the pixels under
it are read back; the figure is the contrast that all but the worst 5% of them reach. All ten palettes × six worlds ×
sixteen slides (invented user "busy"), two moments each.

| Text | Checked | Under the bar before | After | Lowest |
|---|---|---|---|---|
| small (< 66 units), bar 4.5:1 | 16,200 | 314 (lowest 2.82) | 2 | 4.34, a month initial over the City skyline in Arctic |
| large (≥ 66 units, 24 px on a 390 px phone), bar 3:1 | 7,680 | 7 (lowest 2.10) | 0 | 4.18 |

Changes: the background is painted back over the scenery (`VEIL`: 22% on `bg`, 55% on accent slides, where the scenery
is the colour of the words), Constellation stars are fainter, and the footer and footnote type grew (26–30 → 34–40 units).

## GitHub Wrapped, flashing (M13 3.7, 2026-12-30)

`node scripts/wrapped-sheets.mjs <dir> flash` plays each invented user's story at 30 fps and counts, per area of the
frame, brightness changes of 0.1 or more and back (WCAG 2.3.1). Worst second over a quarter of the frame: 1 (limit 3),
from the circle that opens at a slide change. Tapping through faster than that is the viewer's own doing.

## GitHub Wrapped, look review (M13 3.9, 2026-12-30)

Every slide for five invented users and three hostile ones (very long, Japanese, Arabic text), all six worlds, the
transitions, and the player at 1280 × 800 and 390 × 844. Fixed: calendar days without activity were invisible; a lone
"new repository" sprout ran into its caption; the comparison footnote was cut off (footnotes now wrap); message counts
sat far from their words; short lists left large holes; a wipe between two slides of one colour looked like
overlapping text (the circle now has a rim). Contrast and flash checks re-run after the changes: same results.
Not judged: how it looks to someone other than its builder (phase 8).

## GitHub Wrapped, frame times (M13 3.8, 2026-12-30)

MacBook (Apple M2), Chromium with Metal, canvas 950 × 1688 (desktop at 2× density). The machine was busy with other
work (load average 6 to 9), so the worst cases are pessimistic.

Every frame of a story drawn at 60 fps and timed until its pixels exist (dev build; 8 runs: six worlds, three users):

| Median | 99th percentile | 99.9th | Worst, after the first frame | Frames over 33 ms |
|---|---|---|---|---|
| 2.3–3.0 ms | 4.9–7.7 ms | 9.5–43 ms | 18–62 ms | 0 in five runs, 1–4 in three, of about 2,600 |

The very first painting cost 180–600 ms (glyphs, shaders), so the player paints every slide once before its clock starts.

Playing in the production build (`requestAnimationFrame` intervals, whole story): median 16.7 ms, 99th percentile
16.8 ms; 1 to 13 of ~2,500 frames over 20 ms, with stalls up to 400 ms that moved between runs and slides. An idle page
on the same machine stalled too (3 of 2,498 frames over 20 ms, up to 83 ms). `drawFrame`'s own time: mean 0.4–0.6 ms.
**Target:** 60 fps met; "worst frame under 33 ms" met in most runs, not all, on this loaded machine. To be repeated on an
idle one and on a real phone (phase 8).

## GitHub Wrapped, phase 2 (M13, 2026-12-30)

`tests/unit/m13-difference.test.ts`, 200 invented users: no shared creature or melody; at least 95% of pairs differ in 3 or
more of palette, world, genre, key, tempo and slide order; all 10 palettes, 6 worlds and 6 genres occur.

Limitations:
- Without a token the calendar is commits plus the first 100 pull request and 100 issue days of the year.
- "Compared with last year" sets GitHub's raw counts (copies included) against raw counts; for a year in progress it
  compares a part with a whole, and says so.

## GitHub Wrapped, phase 1 (M13, 2026-12-30)

Checked once against the live API from Chromium (public demo account `octocat`, 2012): CORS and the rate-limit headers
work from a browser; 17 requests, none before Generate; 569 search hits reduce to 2 commits.

Limitations:
- Only public repositories and default branches, as GitHub's commit search sees them.
- Where the original of a copied commit is not among the results, a copy's repository is credited (seen for one of the
  two `octocat` commits).
- Commits are dated by the author's own offset, but GitHub's date filter decides which fall in the year: commits within
  hours of New Year may land on the other side.
- Above 3,000 commits the day-by-day figures come from a sample.

## Wrapped music (M13 4.4, 2026-12-30)

Rendered offline in headless Chromium at 48 kHz from the `wrapped-busy` year, each genre at the middle of its tempo
range (`node scripts/wrapped-audio.mjs <dir>`). Levels in dBFS; bands are shares of spectral energy.

| Genre | Peak | RMS whole / intro / from the drop | < 150 Hz | 150 Hz–2 kHz | 2–6 kHz | > 6 kHz |
|---|---|---|---|---|---|---|
| Lo-fi | -1.2 | -16.0 / -25.9 / -15.2 | 29% | 70% | 0.5% | 1.0% |
| Synthwave | -1.2 | -15.8 / -22.5 / -15.2 | 39% | 56% | 3.5% | 1.6% |
| House | -1.2 | -16.1 / -26.8 / -15.2 | 64% | 33% | 1.4% | 1.4% |
| Drum and bass | -1.2 | -16.2 / -20.7 / -15.5 | 27% | 70% | 2.4% | 1.5% |
| Ambient | -1.2 | -16.1 / -23.7 / -15.3 | 18% | 81% | 0.4% | 0.8% |
| Chiptune | -1.2 | -16.3 / -25.2 / -15.5 | 28% | 68% | 3.0% | 1.7% |

- DC offset below 0.0001, first and last 5 ms silent, length equal to the story to the sample.
- Offline render: 1 to 4 s for a 43–46 s story (main thread free: the work is on the audio thread). Firefox takes all
  notes at the start and is likely slower; not measured.
- A sparse year (`wrapped-nightowl`, 9 weeks with commits) has mostly rests in the melody, so bass and drums carry it:
  up to 80% of the energy is below 150 Hz.
- Nobody has listened yet (phase 8.2): these figures say the mix is sound, not that it is good.

## GitHub Wrapped export (M13 phase 5, 2026-12-30)

Dev Mac, Chrome, invented users, 1080×1920 at 30 fps, MP4 (H.264 High + AAC-LC 48 kHz stereo):

| Story | Length | File | Time from click to ready |
|---|---|---|---|
| busy (`fixture-mira`) | 42.75 s | 22.9 MB | 12.9 s |
| night owl (`fixture-nox`) | 43.11 s | 20.1 MB | 9.8 s |

Cards are 0.16 to 0.33 MB PNG. A decoded video frame differs from `drawFrame` at the same time by under 2 of 255 on
average. Not yet tried: a phone, real Safari, and a low-end machine (Firefox and WebKit: § Browsers).

The service worker precaches the export worker chunk (322 kB, mostly the video writer) with everything else, so a video
can be saved offline. It is about 1% of the precache (the build is about 39 MB, mostly grammars and typings) and is kept
on purpose; the page itself still loads it only on export.
