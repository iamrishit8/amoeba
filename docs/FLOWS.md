# Runtime flows

How data moves through amoeba at runtime. Update when a flow changes.

## 1. Analyse a dropped project

```mermaid
sequenceDiagram
  actor U as User
  participant H as Home (ui/input.ts)
  participant S as Store
  participant C as Coordinator worker
  participant P as Parse pool
  participant L2 as L2 worker
  participant DB as IndexedDB

  U->>H: drop folder / files / ZIP, or "Try a sample project"
  H->>H: fromDrop / fromFileList / fromDirectoryHandle (prune ignored dirs), or samplePicked() (lazy chunk, memory source)
  H->>S: analyze(picked)
  S->>C: rpc analyze {source, name, options, retention}
  C->>DB: loadCache(projectId)
  C->>C: ingest (filters, .gitignore, budgets, collect .git files; a ZIP is streamed in 16 KB slices so thousands of entries cannot overflow the unzipper's stack; entries are capped while they inflate, see D46)
  C->>P: scan + L1 parse changed files (unchanged reused from cache)
  P-->>C: FileResult[]
  C-->>S: progress events (throttled ~80ms; one carries file-wall tiles)
  C->>C: L0 + orientation
  C-->>S: snapshot (stage=l0)
  C->>L2: TS/JS program (lazy chunk)
  L2-->>C: exact defs/imports/refs
  C->>C: assemble → detect → schema → deps → health
  C-->>S: snapshot (stage=graph)
  C->>C: git stage (only if .git present)
  C-->>S: snapshot (stage=done)
  C->>DB: saveProject(analysis, sources, cache)
  C-->>S: result {meta, persisted}
  S->>U: ProjectView renders progressively
```

The sample project is the `express-mongoose` fixture inlined at build time (`src/ui/sample.ts`), analysed and stored
like any other project under the name `sample-express-api`; nothing is fetched.

Failure rules: a failing stage adds a notice and the run continues; an ingest failure (nothing analysable) returns a
user-facing error and Home shows the skipped list.

## 2. Re-analyse a stored project

`Home → reanalyze(id)`: if the browser still holds a `FileSystemDirectoryHandle` (permission re-granted), re-read the
folder; otherwise re-run on stored sources. Per-file hashes decide what is re-parsed; `Analysis.reused` reports it (D9).

## 3. Open a stored project

`openProject(id)` → `rpc open` → coordinator loads `Analysis` from IndexedDB and keeps it "active" → store sets
`analysis`. Sources and the search index are loaded lazily on first `source` / `search` request.

## 4. On-demand views (UI thread)

Impact (`core/impact.ts`), Flow tracing (`core/flow.ts`) and the System map view model (`core/mapview.ts`) are computed
in the UI from the in-memory `Analysis`. They must stay bounded (caps, depth limits). Source preview and search go through
the worker (`source`, `search`, `occurrences`), and so do the two derived views that measured over 100 ms at 50 000 files
(D47): the dependency matrix (`dsm`, cached per analysis in the worker) and the export report sections (`sections`).
The views show a skeleton until the reply arrives; `useWorkerQuery` drops replies to superseded requests.

U3 additions that also run on the UI thread from the stored `Analysis` (all bounded, D37): the treemap, matrix,
hotspot, calendar, ER and ring layouts (`src/core/viz/*`), the System map path finder (`importPath`, one BFS) and
flow playback (a timer stepping through an already-traced `Flow`). Locating a search result on the map goes
through the store: `setTab('map', { file })` → the map expands the file's folders and pulses its node.

## 5. Export

Export view → `report.ts` builds sections → Markdown download, Notion ZIP (fflate), print/PDF view (Mermaid → SVG,
print stylesheet), or JSON (`rpc exportJson`, built in the worker).

## 6. Git history (M9)

```mermaid
sequenceDiagram
  participant I as ingest
  participant G as gitStage (coordinator)
  participant E as analyzeGit (isomorphic-git + MemFS)
  participant P as light pipeline (L1 + assemble)
  participant U as HistoryView / report

  I->>G: gitFiles (.git/* bytes, ≤250 MB, repo rooted at the project root)
  G->>E: analyzeGit(gitFiles, analysis)
  E->>E: load MemFS · resolve HEAD/branch · log ≤ maxGitCommits (+ shared pack cache)
  E->>E: per commit (newest first): tree diff vs first parent → renames (D32) → old paths aliased to current names
  E->>E: churn, authors, co-change pairs, message type (all under current names)
  E->>E: churn list · bus factor · co-change + linked (import path ≤4 hops; any depth for tests, D29/D31) · tags peeled
  loop ≤10 snapshots (HEAD, oldest, recent tags, evenly spaced; D30)
    E->>P: code blobs at that commit (keepPaths, parse results shared by blob hash)
    P-->>E: light Analysis → modules / edges / hotspots at the HEAD module depth
  end
  E-->>G: GitResult + churn×complexity hotspot findings
  G-->>U: analysis.git (final snapshot), persisted with the analysis
  U->>U: diffSnapshots(from, to) on demand (core/git/diff.ts, cheap)
```

No `.git` → `gitMessage` explains how to include it. Unreadable `.git` (or no commits) → the stage catches the error,
sets `git = null` and a `gitMessage` with the reason; every other stage's output is kept.

## 7. Offline

Production build registers `sw.js` (generated by `offlinePlugin`) which precaches every built asset, including lazy
chunks (grammars, TS compiler, Mermaid). Same-origin GETs are cache-first; cross-origin requests are never touched.

## 8. Cancel

`cancel()` terminates the coordinator worker (and with it the pool and L2 worker). The client creates a fresh worker
on the next request. Nothing partial is persisted.

A worker that dies on its own (out of memory, a crash in WASM) fires `error` on the UI side: `client.ts` rejects every
pending call with "The analysis worker stopped unexpectedly…", drops the worker, and the next call starts a fresh one.
The store shows that message in the error banner and returns to Home (covered by `m12-robustness.spec.ts`).
WebKit sends no `error` event for a dead worker, so the client also runs a watchdog while a call is pending: no message
at all (the coordinator's 2 s heartbeat included) for 30 s fails the call with "stopped responding" (D49).

## 9. Decisions and onboarding (M10)

Both are `deep` stages that run in the coordinator after the graph, deps, health and git stages, from the in-memory
`Analysis` plus the text of the project's own files (`ctx.unitByPath`).

```mermaid
flowchart LR
  A["finished analysis<br/>tech · frameworks · routes · schema · deps · findings · git"] --> D["decisionsStage<br/>ADRs → resolved<br/>16 detectors → inferred"]
  T["README · ADRs · Dockerfile<br/>Makefile · manifests · .env*"] --> D
  T --> O["onboardingStage<br/>path · glossary · run · checklist"]
  A --> O
  D --> O
  D --> S[("Analysis.decisions")]
  O --> S2[("Analysis.onboarding")]
  S --> V["Decisions view · export section"]
  S2 --> W["Onboarding view · export section"]
```

The Decisions and Onboarding views only read the stored analysis (nothing is recomputed in the UI, nothing is
fetched). A version-1 analysis stored before M10 has no `onboarding` and empty `decisions`; both views tell the user to
re-analyse. Checklist ticks are written to `localStorage` under `amoeba-onboarding-<projectId>` and are not part of the
analysis or its export.

## 10. GitHub Wrapped: reading a year (M13)

Home's card is a plain link to `#wrapped`; the page's code loads then. Nothing is requested until **Generate**. Every
request goes through `src/net/github.ts` (D51).

**With a token** (optional): `parseToken` → a ref on the page (the field is emptied) → `fetchYear({ token })` →
`githubFetch` adds `Authorization: Bearer` for `api.github.com` only. It is in no address, `WrappedData`, `Metrics`,
message or store, and no worker gets it (D60). Then, after the profile: `POST /graphql` for the calendar (this year and
last) and the repositories (D61); refused → a notice and the REST repository list instead; 401 → `bad-token`. The page builds everything from `redact(metrics)` unless the switch is on; `saveWrapped` redacts too (D62).

**See an example** makes no request and stores nothing: `exampleMetrics()` (`core/wrapped/data/example.ts`) builds an
invented year, runs it through `computeMetrics`, and from there it is the same path as a fetched story (with no profile
picture). It also cancels a fetch that is running.

```mermaid
sequenceDiagram
    participant P as Wrapped page
    participant R as core/wrapped/github.ts
    participant N as net/github.ts
    participant G as api.github.com
    P->>R: fetchYear(login, year, signal)
    R->>N: GET /users/{login}
    N->>G: (no cookies, no referrer)
    Note over R: unknown login or organisation: stop here
    R->>G: commit totals, PR / merged / issue counts, the same for last year
    R->>G: repositories, then commits (month windows above 1,000; a sample above 3,000)
    G-->>R: 403 with a reset time
    R-->>P: progress (waitingUntil): countdown, Cancel, Show me what you have
    R->>G: language of up to 8 other repositories (skipped if limited)
    R-->>P: WrappedData (stopped = why, when incomplete)
```

- One `AbortSignal` serves both buttons: `fetchYear` returns what it has with `stopped.kind = 'stopped'`; Cancel throws the
  result away. Before the profile has arrived there is nothing to keep, so failures are thrown (`WrappedError`).
- Limits are tracked per endpoint from the `x-ratelimit-*` headers, so the reader waits before being refused.
- A count that was never fetched stays `null` and is shown as unknown, never as zero.
- The result goes through `computeMetrics`; the metrics (not the commits) are saved in the `wrapped` store and the page
  shows the table and the story built from them. Opening a saved story makes no request.

```mermaid
flowchart LR
    W[buildWrapped] --> P[Player: modal dialog]
    C[Clock: play, pause, seek] --> P
    A[AudioContext running] -->|audio clock replaces the silent one| C
    C -->|start, stop| S[synth.perform: notes 0.6 s ahead]
    I[tap, hold, keys, hidden tab] --> C
    P -->|fonts, avatar loaded once| D[drawFrame each animation frame]
    P --> B[progress segments]
    C -->|reaches the end| E[end card: Replay, Done]
```

## 11. GitHub Wrapped: saving pictures and video (M13)

All on the device; no request is made.

```text
end card ─ Save image ─► drawCard (page canvas) ─► PNG File ─► download / share
end card ─ Save video ─► export.ts (lazy) ─► worker: probe codecs ──► none ─► "cannot make videos" + the pictures
                              │
                              ├─ renderScore on the page (OfflineAudioContext), channels transferred
                              ├─ @font-face rules and the avatar (ImageBitmap) handed over
                              ▼
                         worker: drawFrame(n / 30) → VideoEncoder, sound → AudioEncoder → mediabunny → MP4 or WebM
                              ▼
                         File on the page (kept while the story is open) ─► download / share
```

Cancel (or closing the screen) terminates the worker; music already being rendered is thrown away.
