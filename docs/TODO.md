# TODO and roadmap

The single source of truth for what's done, what's next and what's left. Update it in the same commit as the work.
Statuses: `[ ]` open · `[~]` in progress · `[x]` done. Each milestone is done only per DEFINITION_OF_DONE.md.

## Now

**M10 and U4 are done** (owner approved 2026-12-01, together with the go-ahead for M12).
**M11 (AI Q&A) is dropped** (D45): amoeba stays fully local. **The app is renamed to amoeba** (D44).
**M12 is built and waiting for owner review** (2026-12-02; dev server at http://localhost:5173): rename (slice 0),
robustness (1), scale + performance (2), browsers + deploy + README (3). Suites: 295 unit (+3 opt-in benches); 61 e2e
(59 by default + the opt-in frame-time and screenshot specs), passing in Chromium, Firefox and WebKit (`BROWSERS=all`: 173 passed, 10 skipped).
**Next: M13, GitHub Wrapped** (owner request 2026-12-30, plan approved, phases 1 to 6 done, phase 7 is next). It goes ahead of the follow-ups listed
under M10, M12 and U2, and the backlog.

---

## Roadmap

| # | Milestone | Status |
|---|---|---|
| M1 | Scaffold, worker architecture, ingestion (file/folder/ZIP), filtering, L0, IndexedDB persistence, orientation page | ✅ |
| M2 | L2 TypeScript graph (compiler API), zoomable system map, search | ✅ |
| M3 | L1 tree-sitter for 13 languages, heuristic resolver, confidence labelling, L1-vs-L2 benchmark | ✅ |
| M4 | Pluggable framework detectors + request/flow tracer | ✅ |
| M5 | Dependency intelligence (cycles, coupling, god modules, layering, packages) + health signals | ✅ |
| M6 | Impact analysis (transitive dependents, affected entries/tests, risk), verified against `tsc` | ✅ |
| M7 | Schema reconstruction (11 ORM/DDL sources), ER diagram, entity read/write map | ✅ |
| M8 | Export: Markdown, Notion ZIP, print/PDF with SVG diagrams, JSON | ✅ |
| U1 | UI review + refresh (grouped nav, unified selected state, tinted badges, icon toggle) | ✅ 2026-11-18 |
| D1 | Documentation system (CLAUDE.md, docs/, Definition of Done, docs Stop hook) | ✅ 2026-11-18 |
| M9 | Git layer: churn, co-change, bus factor, time-travel | ✅ 2026-11-18 |
| U3 | Motion + codebase visualisations (treemap, dependency matrix, hotspot map, activity heatmap, animated flows) | ✅ slices 1–3 (slice 4 moved to U4) |
| M10 | Decisions view + onboarding guide + generated docs | ✅ 2026-11-20 |
| U4 | Help manual on the Home page (every page, how to read it, terminology) + U3 slice 4 (illustrations, logo, performance, polish) | ✅ 2026-11-20 (approved 2026-12-01) |
| M11 | ~~AI Q&A (bring-your-own key) + AI-enhanced summaries~~ | ❌ dropped 2026-12-01 (D45) |
| M12 | Scale hardening, robustness tests, performance pass, polish + rename to **amoeba** | ✅ built 2026-12-02 (review pending) |
| U2 | Visual redesign (warm palette, mono type, new diagrams) + rename to **imex** | ✅ 2026-11-19 |
| M13 | GitHub Wrapped: a personal year-in-code story with its own look, music, video and image export | 🚧 phases 1–6 of 8 done 2026-12-30 |

---

## M13: GitHub Wrapped (planned)

Added 2026-12-30 at the owner's request, ahead of the open follow-ups. Enter a GitHub username or profile link, get a
full-screen animated story of that person's year, with its own look and its own music, and save it as a video or an
image. Decisions: D51 (network), D52 (one renderer, look and motion), D53 (music and video).

**Settled with the owner:** profiles, not single repos · username only, plus an optional token that is never saved ·
Wrapped is the only feature that goes online · loud look of its own with amoeba touches · year picker, default 2026 ·
PNG cards **and** video **and** music, all different for each user.

### What the user sees
1. Home gets a "GitHub Wrapped" card. It opens the Wrapped page: username or link, year, optional token (collapsed, from phase 7), and
   a line saying exactly what will be requested and from where. Nothing is sent before **Generate**.
2. Progress in plain words ("1,200 of 2,672 commits"), with Cancel and "Show me what you have".
3. The story: full screen, 9:16 stage, segmented progress bar, music. Tap or ←/→ to move, Space or hold to pause, M to
   mute, Esc to close.
4. The end card: Replay, Save video, Save image (story 1080×1920, square 1080×1080), Share where the browser supports it.

### Slides
A story has 10–14 slides. Slides marked * are always shown; the rest compete on how unusual the number is for that user,
so the choice of slides also differs per user. A slide with too little data is left out, never shown with a zero.

| # | Slide | Data | Confidence |
|---|---|---|---|
| 1* | Opening: avatar, name, year | profile | resolved |
| 2* | Total contributions, counting up | calendar (token) or commits + PRs + issues (no token) | resolved / heuristic |
| 3* | The year as a heatmap | same | resolved / heuristic |
| 4 | Longest streak, longest break | daily counts | same as 3 |
| 5 | Busiest day and month | daily counts | same as 3 |
| 6 | 24-hour clock: night owl or early bird | commit times with their own UTC offset | resolved; heuristic if > 20% have no offset |
| 7 | Weekday rhythm, weekend share | commit times | as 6 |
| 8 | Commit messages: top words, shortest, "fix" count, latest-night commit | commit messages | resolved |
| 9* | Top 5 repos, countdown | commits per repo | resolved |
| 10 | Languages as "genres" | main language of each repo, weighted by commits | heuristic |
| 11 | PRs opened / merged, issues, reviews (reviews: token only) | search counts | resolved |
| 12 | Open source: repos of others contributed to | repo owner ≠ user | resolved |
| 13 | New repos, most-starred | repos created in the year; stars are today's count | resolved |
| 14 | Compared with last year | last year's totals (counts only) | as 2 |
| 15* | Coder personality, with the numbers behind it | rules over the metrics | heuristic |
| 16* | Summary card | all | labelled |

### What makes each one different
Everything comes from `identity(login, year, metrics)`: a hash of `login + year` seeds the choices, the metrics steer them.
Same user, same year and same data always give the same result (tests, replays and re-exports rely on it).

| Part | Driven by | Variety |
|---|---|---|
| Creature: the user's own amoeba, on every slide | 12 lobes = commits per month, nucleus = share of the top repo, texture = languages | continuous |
| Visual world (background and transitions) | personality, then seed | 6: orbits, city, waves, constellation, cells, weave |
| Palette | top language family, then seed | 10 hand-made palettes, all text pairs AA |
| Slides and their order | most unusual numbers first, between fixed start and end | varies |
| Music genre | hour-of-day profile and pace, then seed | 6: lo-fi, synthwave, house, drum and bass, ambient, chiptune |
| Tempo | commits per active day | 72–172 BPM, inside the genre's range |
| Key and scale | seed for the key; late-night share for minor/major | 12 keys × 4 scales |
| Melody | the 52 weekly totals become the notes: busier week = higher note, empty week = rest | the user's own tune |
| Drums and bass | the 7 weekday totals set the accents; long streaks hold the bass longer | varies |

The music is synthesised with Web Audio: no samples, no audio files, no licences. Slide changes land on bar lines, and
the busiest-week slide gets the drop.

### How it is built
- `src/core/wrapped/` (pure, Node-tested): `types.ts`, `input.ts` (username or link → login), `github.ts` (requests and
  paging; `fetch` is passed in), `metrics.ts`, `persona.ts`, `identity.ts`, `story.ts` (slides and timeline), `score.ts` (notes)
- `src/net/github.ts`: the only file in the app allowed to call another origin; allowlist `api.github.com` and
  `avatars.githubusercontent.com`
- `src/ui/wrapped/`: `WrappedPage.tsx`, `Player.tsx`, `draw/` (`drawFrame(ctx, story, t)` and the six worlds), `synth.ts`, `share.ts`
- `src/workers/wrapped-export.worker.ts`: draws on an `OffscreenCanvas`, encodes and writes the video file
- IndexedDB: new `wrapped` store (DB version 1 → 2), key `login:year`, holding computed metrics only: no token, no raw
  commit list. The few words and messages shown on slides are kept. Can be deleted from the Wrapped page
- Everything loads lazily: the Home and analysis bundles do not grow by more than 5 KB gzipped

### Checked on 2026-12-30 (so the plan does not rest on guesses)
- From a browser, `api.github.com` allows cross-origin calls, also with an `Authorization` header; avatars too. The public
  contribution calendar page does not, so without a token the calendar is rebuilt from commits, PRs and issues
- Anonymous limits: 10 searches a minute, 60 other calls an hour; GraphQL needs a token. A search returns at most 1,000
  results, so busy years are split into date windows
- Commit search returns the author's UTC offset for many commits, but not all (`Z` for 45 of 100 in one sample)
- "Sign in with GitHub" needs a server for the token exchange, so it is out (D19)
- Chromium encodes H.264 + AAC at 1080×1920. Per MDN, Firefox has no AAC encoder → WebM (VP9 + Opus) there. Safari encodes
  audio only from version 26 → older ones get the image cards and a clear message
- `mediabunny` (MP4/WebM writer): MPL-2.0, about 72 KB gzipped for what we need, no runtime dependencies of note

### Phases (restructured 2026-12-30: everything that needs the owner comes last)

**How we work through them**
- Every numbered feature is **one commit** with its tests and docs (`M13: 1.2 …`). Each phase ends with typecheck, unit, e2e
  and build green, then **one push to `main`**.
- Phases 1–7 need nothing from the owner and run one after the other without waiting for approval. Phase 8 collects
  everything only the owner can do. An open question gets a sensible default, noted under 8, instead of stopping the work.
- Because look and sound are reviewed late, everything likely to change by taste (palettes, worlds, slide wording, genre
  settings, personalities) is data in its own file, so feedback in phase 8 means editing values, not rewriting code.
- Until 6.4 the page is reachable only by its address (`#wrapped`), with no link on Home: `main` never shows a half-built feature.

**Phase 1: data, public only**
- [x] 1.1 Invented GitHub users as fixtures with `ground-truth.json`: busy, quiet, night owl, one repo, empty year, 3,000+ commits
- [x] 1.2 `input.ts`: `name`, `@name`, `github.com/name`, full URLs; clear errors for repo links, organisations, invalid names
- [x] 1.3 `src/net/github.ts` (the only door out) + a guard test that no other file calls another origin
- [x] 1.4 `github.ts`: profile, repos, commits in date windows, PR / merged / issue counts, last year's totals
- [x] 1.5 Rate limits: visible countdown, cancel, keep partial results. Above 3,000 commits it stops fetching details, uses the
      exact total, and says the habits slides are based on a sample
- [x] 1.6 Wrapped page: form, "what will be requested" line, progress, privacy pill state, plain table of results. Messages for
      unknown user, no activity, rate limited, offline, blocked by the site's security policy
- [x] 1.7 E2E with GitHub mocked: zero requests before Generate, every failure message. CLAUDE.md privacy rule and
      README wording updated

*Done when:* a real public username gives a correct table of numbers.

**Phase 2: metrics, personality, identity**
- [x] 2.1 `metrics.ts`: every number in the slide table with its confidence. Reuses `core/viz/calendar.ts`. Handles leap years,
      time zones, a year still in progress ("so far"), bots, merge commits
- [x] 2.2 `persona.ts`: 12 personalities as rules with their evidence (Midnight Refactorer, Weekend Warrior, Streak Machine,
      Polyglot, Open Sourcerer, Bug Hunter, …). Friendly wording only; quiet years get a kind one
- [x] 2.3 `identity.ts`: seed, creature, world, palette
- [x] 2.4 `story.ts`: slide choice, order and timeline
- [x] 2.5 `score.ts`: genre, tempo, key, melody, drums, bass as notes
- [x] 2.6 Difference test: same input → identical output; 200 invented users → no two share a creature or melody, and any two
      differ in at least 3 of palette, world, genre, key, tempo and slide order in ≥ 95% of pairs
- [x] 2.7 `wrapped` store in IndexedDB (DB version 2, migration test), reopen and delete

*Done when:* the page also lists personality, palette, world, genre and notes for a user.

**Phase 3: the story player**
- [x] 3.1 `drawFrame` base: stage, type, transitions, the creature, first world and first palette
- [x] 3.2 Slides 1–8
- [x] 3.3 Slides 9–16
- [x] 3.4 The other five worlds
- [x] 3.5 The other nine palettes, contrast-checked
- [x] 3.6 `Player.tsx`: timeline, progress bar, tap / keyboard / hold, resize, full screen, desktop framing
- [x] 3.7 Accessibility: slide text mirrored in the DOM, "view as list", still slides under reduced motion, no flashing above
      3 per second
- [x] 3.8 Frame budget: 60 fps on the dev Mac, worst frame under 33 ms, numbers in QUALITY.md. E2E: play to the end, keyboard,
      reduced motion, very long and non-Latin names
- [x] 3.9 Self-review of screenshots of every slide in every world; problems fixed before moving on

**Phase 4: music**
- [x] 4.1 `synth.ts`: instruments and one mix chain with a limiter
- [x] 4.2 Live playback in sync with the slides (the audio clock leads); pause, seek, mute (remembered), volume
- [x] 4.3 Lo-fi, synthwave, house
- [x] 4.4 Drum and bass, ambient, chiptune
- [x] 4.5 Offline render of the same score for the video. Tests: not silent, no clipping, right length

**Phase 5: images and video**
- [x] 5.1 PNG cards, story 1080×1920 and square 1080×1080
- [x] 5.2 Video in a worker: 1080×1920, 30 fps, 35–50 s, target under 40 MB. MP4 (H.264 + AAC), else WebM (VP9 + Opus), else
      images only with an explanation. Codec picked with `isConfigSupported`
- [x] 5.3 Progress, cancel, page stays responsive
- [x] 5.4 Share sheet through `navigator.share` when files are supported, else download
- [x] 5.5 Tests: the exported file is read back (duration, size, both tracks); a video frame matches the player at that time

**Phase 6: finish what needs no owner**
- [x] 6.1 Built-in invented example profile ("See an example", works offline, no request, not saved)
- [x] 6.2 Manual entry with a worked example, terms, shortcuts
- [x] 6.3 Chromium, Firefox and WebKit through Playwright; phone width; light and dark around the story (QUALITY.md § Browsers)
- [x] 6.4 Home card: the feature becomes visible (+2.2 KB gzipped in the Home bundle)
- [x] 6.5 `docs/DEPLOY.md`: default policy with the two GitHub hosts in `connect-src`, strict policy kept as "Wrapped off"; both tested. The default
  policy also needs `https://avatars.githubusercontent.com` in `img-src` (the profile picture is an image, not a fetch;
  found in 5.2: `tests/e2e/m13-export.spec.ts` runs the export under that policy)
- [x] 6.6 ARCHITECTURE, FLOWS, CONVENTIONS, QUALITY, README screenshot

**Phase 7: token mode, built against mocks**

Notes from phase 6, for whoever builds it:
- `githubFetch` (`net/github.ts`) only sends anonymous GETs, and the `Fetch` type in `core/wrapped/types.ts` only carries
  `signal`: both need a method, body and `Authorization` header (GraphQL is `POST https://api.github.com/graphql`; the
  host, the allowlist and both DEPLOY.md policies already cover it). `credentials: 'omit'` stays.
- `tests/wrapped-mock.ts` answers no `/graphql` yet. Without a real token its response shapes come from GitHub's schema
  docs, not from a live check: say so, and compare in 8.3.
- A bad or expired token needs its own `ProblemKind` and plain message; rate limits differ with a token (and GraphQL
  counts points). `contributionsCollection` spans at most one year, and private detail is only visible for the token's
  own login: say what happens for someone else's.
- `Metrics` is what gets stored and everything is drawn from it, so private repository names and commit messages must be
  removed or marked there (7.3), not at drawing time; the table and "Your story" card under the player show them too.
  Bump `METRICS_VERSION` when the shape changes (older saved stories stop being listed).
- Wording that says "public" or "anonymous" must change: the request line and countdown on the Wrapped page, the manual
  entry and its Privacy items (`help/content.ts`), README, and the Home card.
- The example (`core/wrapped/data/example.ts`) builds `WrappedData`; give it any new required field.
- [x] 7.1 Token field (collapsed, optional). In memory only: never stored, logged, put in a URL or in an error message; tested
- [x] 7.2 GraphQL data: exact calendar, reviews, language sizes, private contributions if the token allows them
- [ ] 7.3 Private repos: names hidden in story and exports by default ("a private project"), with a switch to show them;
      their commit messages never on a slide
- [ ] 7.4 Bad, expired or too-narrow token messages; a short "how to make a read-only token" guide on the page

**Phase 8: the owner's part** (nothing here blocks phases 1–7)
- [ ] 8.1 Review the look: slides, worlds, palettes, personalities, wording. Defaults taken in phase 3, to confirm: the
  story opens by itself after Generate and on reopening, with the numbers under it; wide screens frame the 9:16 stage
  in the palette's background with arrows beside it; scenery is dimmed behind text (more on accent slides); the footer
  is larger than first drawn; the end card has Save video, Save
  image, Share (where files can be shared), Replay and Done. Defaults taken in phase 5, to confirm: the square card's
  layout; video at 5 Mbit/s (about 18 MB); a finished video is offered with Download / Share, never saved by itself
- [ ] 8.2 Review the sound: the six genres. One that is not good enough is dropped. Defaults taken in phase 4, to
  confirm: sound starts by itself where the browser allows it, else a "Tap for sound" button; volume 80%; with
  reduced motion sound is off until turned on (each time) and then plays while the slides stay still
- [ ] 8.3 Create a read-only GitHub token, try it in the app, compare the numbers with the GitHub profile page
- [ ] 8.4 Try it in real Safari and on a real phone; post one exported video to a real app; watch a whole story on an idle
  machine for stutter (3.8 measured on a busy one)
- [ ] 8.5 Deployment: apply the new security policy on the host, if and where amoeba is hosted
- [ ] 8.6 The M12 review that is still open
- [ ] 8.7 Final approval of M13 (Definition of Done)

Defaults chosen where the plan was silent (say if any should change):
- Phase 6: the example is "Alex Example" (@example-coder), year 2025, not saved. The Home card sits under the drop zone,
  in the Ultraviolet palette in both themes. The recommended security policy now allows the GitHub hosts (D59). The
  service worker precaches the 322 kB export chunk so saving a video works offline.
- The year picker starts on the current year, except in January, when it starts on the year just ended.
- A commit that exists in many repositories counts once (D54). Last year's commit figure is GitHub's raw count, copies
  included, and is labelled as such.
- The calendar, streaks and busiest day count commits plus the days pull requests and issues were opened (first 100 of
  each kind, from the same requests as the counts). Habits (hours, weekdays, words) use commits only.
- Commits with a tool-written message (`[skip ci]`, dependency bumps, release commits) count, but are left out of habits.
  Merges are left out of words. Night is 22:00–04:59.
- Personalities (names, wording, thresholds) are in `src/core/wrapped/data/personas.ts`. Below 30 contributions the
  year is "quiet" and gets Quiet Gardener; Steady Builder is the one for no standout habit.
- Slide lengths, "ordinary" values and the 43 s target are in `data/slides.ts`; at most 14 slides. A year with no
  activity has no story. Without a busiest-day slide the music's drop goes on the heatmap.
- Story look (phase 3): each slide fills the screen with the palette's background or one of its accents
  (`data/look.ts`); words are in `data/copy.ts`. The creature has slowly blinking eyes (`EYES`). The streak chain
  draws at most 50 links and the garden of new repositories at most 24 sprouts; the numbers above them are exact.
- Genre fits, tempo ranges, drum patterns, scales and chord progressions are in `data/genres.ts`. The scales are
  major, major pentatonic, natural minor and dorian; a late share of 25% or more picks a minor one.
- Saved stories are kept until deleted (the project retention setting does not apply); "Clear all data" removes them
  too. An incomplete read never replaces a complete one. A reopened story shows no profile picture, because loading it
  would be a request nobody pressed Generate for.
- While a tab still runs the version from before this database upgrade, a new tab waits for it to be closed.

After each feedback round: fixes, one commit each, then a push.

### Later (not in M13)
- [ ] Repo Wrapped: the same story for a dropped codebase, from the M9 history, fully local
- [ ] Lines added / removed (one request per commit without a token), two-person comparison, GitLab

### Risks
| Risk | Answer |
|---|---|
| Anonymous rate limits make busy users wait minutes | progress, "Show me what you have", 3,000-commit cap; token option from phase 7 |
| Generated music sounds cheap | reviewed in 8.2; if a genre is not good enough it is dropped, not shipped |
| Numbers differ from the profile page without a token | labelled "public activity, approximate", with the reason |
| Look and sound are reviewed late, so changes could be costly | taste lives in data files; screenshots self-reviewed in 3.9 |
| Video export is slow or unsupported | tested at runtime, images always work |

---

## M9: Git layer ✅

Engine: `analyzeGit` produces `GitResult` (commits, churn, authors, bus factor, co-change, message types/keywords, tags,
≤10 architecture snapshots) + churn×complexity `hotspot` findings; `diffSnapshots` (`src/core/git/diff.ts`) compares two snapshots.

- [x] History engine over an in-memory `.git` (isomorphic-git), wired in as `gitStage`
- [x] Test fixture with history: `tests/git-fixture.ts` builds the `git-history` repo at test time (12 commits,
      3 authors, a co-changing pair with no import, a single-owner file, an annotated tag, a module added late);
      planted truth in `tests/fixtures/git-history/ground-truth.json` (D28)
- [x] Unit tests `tests/unit/m9-git.test.ts` (35): churn, authors, bus factor, co-change (direct/indirect link,
      test↔test skipped), `classifyMessage`, snapshots, `diffSnapshots`, hotspots, report section, truncation,
      no `.git`, corrupt `.git`, `enableGit: false`
- [x] History view (`src/ui/HistoryView.tsx`, group *Assess*, `projectOnly`, badge = hidden-coupling pairs):
      stats, churn table with Impact jump, co-change with "hidden coupling" filter, ownership + authors,
      commit types + keywords, empty state
- [x] Time-travel: snapshot timeline + from/to pickers → files/lines/modules/complexity deltas, modules
      added/removed/changed, module edges new/dropped, complexity growth of the most complex files
- [x] Health view: hotspots render when history exists (covered by the e2e)
- [x] Export: "History" section in `report.ts` (Markdown, Notion, print)
- [x] E2E `tests/e2e/m9-history.spec.ts`: ZIP with `.git` → churn, co-change, bus factor, time-travel, hotspots, export; no-`.git` empty state
- [x] Measured on express and fastify (`npm run bench:git`); numbers and limitations in QUALITY.md
- [x] Docs: ARCHITECTURE, FLOWS §6, DECISIONS D28–D30, CONVENTIONS (`.num`), QUALITY
- Fixed on the way: snapshots of repos whose code all sat in one folder lost that folder from their paths
  (memory source `keepPaths`); `require('..')` to the project root index was unresolved (`resolve-js.ts`);
  isomorphic-git calls now share a pack cache (git stage 8× faster on express)

**Follow-ups** (fixed 2026-11-19, at the start of U2)
- [x] Peak memory: profiled. The pack cache retains nothing; the git stage retains ≈50 MB heap + ≈50–65 MB
      buffers on fastify and nothing afterwards. The old 0.5–0.8 GB was the process baseline (QUALITY.md, D32)
- [x] Test ↔ code co-change shown as hidden coupling: `require('..')` and self-imports now resolve through
      `package.json` `main`/`exports` (also fixed `main: x.js` resolving to `x.d.ts`); tests link at any depth (D31).
      Fastify: 25 → 7. Planted truth: `tests/fixtures/git-moves`
- [x] Rename detection: exact + similarity renames (D32), history merged under the current name, "Renamed and
      moved files" card in History and table in the export

## U3: Motion + codebase visualisations ✅ (slices 1–3; slice 4 moved to U4)

Goal: make the codebase easier to *see*. Motion only where it explains something (what changed, where to look, how
things connect), and new pictures of the code that the tables and the node graph can't give. Everything stays local,
uses the U2 tokens, and has a plain fallback.

**Ground rules (now D36)**
- Motion has a job: show a transition, draw the eye, or play back a sequence. No decorative looping animation.
- `prefers-reduced-motion` turns every non-essential animation off, and the app stays fully usable without motion.
- Only `transform` / `opacity` / SVG dash offsets are animated. Graph animations switch off above 200 visible nodes.
- No animation library. CSS + Web Animations API + View Transitions API (with a no-op fallback). For layouts, either
  `d3-hierarchy` (≈ 10 KB, tree-shaken) or a hand-written squarified treemap (decided in slice 2).
- Layout maths (treemap, matrix ordering, buckets) lives in `src/core/viz/*` as pure, bounded, Node-tested
  functions. Rendering stays in `src/ui`. Every visual links back to files, and inferred values show their confidence.
- Each new picture has a table or list fallback, an accessible name/summary, and `data-testid`s.

**Slice 1: Motion foundation** (makes the whole app feel alive, little risk)
- [x] Motion tokens in `index.css`: `--dur-1/2/3` (120 / 200 / 320 ms), `--ease-out`, `--ease-spring`, plus a global reduced-motion rule
- [x] View changes: View Transitions API cross-fade + slight rise between tabs; the nav highlight slides to the selected item
- [x] Enter motion: cards fade up in a short stagger on first render of a view (once, not on every re-render)
- [x] `Stat` numbers count up; `Sparkline` draws in; `RiskBar` / language bars grow from 0
- [x] Skeleton → content cross-fade; source panel slides in/out; chips/buttons press feedback; focus-ring transition
- [x] **Analysis progress, redesigned**: a stepper (Read files → Parse → Graph → Detect → Schema → Health → History) that
      advances with the real pipeline stages, plus a live "file wall": one tile per file, coloured by language as it is parsed
- [x] Unit: none (pure CSS/UI). E2E: reduced-motion emulation leaves no running animations; tab switch still works
      (in `tests/e2e/u3-visuals.spec.ts`, committed with slice 3; the stepper's phase mapping is unit-tested in slice 2)
- Found on the way: enter animations with `fill-mode: both` kept a stacking context and covered the Impact
  suggestions dropdown; now `backwards` (D36)

**Slice 2: New codebase visualisations** (the "graphics" part)
- [x] **Codebase treemap** (new hero card on Orientation): directories → files sized by lines. Colour modes: role, language,
      complexity, churn (with history). Click to drill into a folder with an animated zoom, breadcrumb to go back,
      hover card with path, size, role and confidence, double-click opens the source
- [x] **Dependency matrix (DSM)** on Dependencies: module × module heat-map of import counts, ordered so layers read
      top-down; cycles outlined in `--bad`, layering violations in `--warn`; click a cell to list the imports behind it
- [x] **Hotspot map** on Health: scatter of complexity (y) × churn (x), bubble size = lines, role colour, the
      "risky" top-right quadrant shaded. Without `.git`: complexity × fan-in, with a note
- [x] **Commit activity heat-map** on History: GitHub-style calendar of commits per day, plus a per-author timeline strip
- [x] **Language / role breakdown**: stacked bar or donut on Orientation, replacing the plain language bars
- [x] `src/core/viz/`: `treemap.ts` (squarified, ≤ 5 000 cells, rest grouped as "other"), `matrix.ts` (module
      ordering + cell aggregation), `calendar.ts` (day buckets, time zone safe), `scatter.ts` (quadrant thresholds).
      Unit tests `u3-viz.test.ts` with planted truth on the fixtures (e.g. express-mongoose: the cycle shows as a
      symmetric pair of cells; the git-history calendar has 12 commit days)
- [x] Also in `src/core/viz/` (used by slice 3): `path.ts`, `radial.ts`, `er.ts`, `progress.ts`. 17 unit tests;
      planted truth added by hand under `u3` in the express-mongoose and git-history `ground-truth.json` (D37)

**Slice 3: Diagrams that move**
- [x] System map: animated expand/collapse (nodes glide from the cluster's position), "marching ants" on the edges of
      the focused node, pulse when a search result is located on the map
- [x] System map: **size by** (lines / fan-in) and **colour by** (role / language / complexity / churn) controls
- [x] System map: **path finder**: pick two files to highlight the shortest import path between them, step by step
- [x] Flows: **playback**: ▶ steps through the trace, highlighting each step in the list and the graph in sync, with a
      dot travelling along the edge (the mockup's dashed "flow" line); pause / step / speed
- [x] Impact: **blast radius** picture: radial rings by distance from the target, animated outward ripple, rings
      labelled "direct", "2 steps", …; tests and entry points marked
- [x] History time-travel: **play through snapshots**: module graph and numbers morph from one snapshot to the next
- [x] Data: in-app **interactive ER diagram** (entity cards with fields, relation lines with cardinality, click to
      focus); Mermaid stays for exports and print
- [x] Export the current graph view as SVG/PNG (Cytoscape `png()`; SVG through the existing Mermaid path where possible)
- [x] Locate: Search → "show on map" expands the file's folders and pulses its node
- [x] E2E `tests/e2e/u3-visuals.spec.ts` (9 tests, written now rather than in slice 4): reduced motion, nav
      highlight + stepper, treemap drill/breadcrumb/tip/table, matrix cycle + cell detail, calendar tooltip,
      snapshot play-through, hotspot point, flow playback to the last step, blast radius rings, ER focus, path
      finder, colour/size controls, PNG + SVG export, locate pulse. `m7-data.spec.ts` now switches the ER card to
      "as exported" before checking the Mermaid SVG
- Design notes: marching ants run 1.6 s, then edges return to their confidence style; collapse has no animation
  (only expand glides); playback works under reduced motion, just without the travelling dot (D38)

**Slice 4: Illustration and polish** → moved to phase U4 (2026-11-20, owner request), where it is built together with the
Home help manual because the Home hero illustration and the manual share one layout. The checklist lives there.

**Out of scope:** 3D views (e.g. "code city" in WebGL), sound, and any animation that loops while idle.

**Open questions for the owner** (defaults in brackets; slices 1–3 went ahead on the defaults: one review for
slices 1–3 as asked, no 3D view, no d3: hand-written layouts, D37)
1. Review cadence: one review at the end, or one per slice? [one per slice: this phase is more about taste]
2. 3D "code city" view: skip, or add as an optional experimental tab? [skip]
3. Is `d3-hierarchy` OK as a small new dependency? [yes, if the hand-written treemap gets fiddly]

## M10: Decisions view + onboarding guide + generated docs ✅

Engine: `decisionsStage` fills `Analysis.decisions` (ADRs as `resolved` + 16 detectors); `onboardingStage` fills
`Analysis.onboarding`. Both `deep` stages after deps, health and git. `ANALYSIS_VERSION` is 2.

- [x] Design the decision catalogue: DECISIONS D40 (what we infer, the three kinds of "why", no invented absences) and D41 (onboarding)
- [x] `decisionsStage`: evidence (file:line), confidence, trade-offs; ADRs (Nygard + MADR, `docs/adr`, `docs/decisions`,
      `adr-NNN`) read as `resolved` with status/date/number; README rationale quoted with its line
- [x] Planted truth for decisions and onboarding in the six fixtures' `ground-truth.json` + unit tests
      `m10-decisions.test.ts` (34) and `m10-onboarding.test.ts` (40): exact decision ids per fixture, confidence, wording,
      evidence files, counted observations with lines, honesty invariants (every file/line exists, a resolved "why" always
      quotes a file), edge cases (no signal, no auth, no HTTP, File Mode, malformed ADR, superseded ADR, XSS in an ADR)
- [x] **Decisions view** (*Understand*): category filter, list + detail (evidence, why it appears built this way, how it
      holds up here, trade-offs), keyboard, "re-analyse" hint for pre-M10 projects
- [x] **Onboarding view** (*Understand*): first-week checklist (Day 1 / Days 2–3 / Days 4–5, ticks kept locally, "Open in imex"
      jumps to Flows/Data/Decisions/Health/Impact/History), reading path, how to run it (prerequisites, commands with
      confidence + copy button, env example values from templates only, ports), glossary
- [x] Export: "Onboarding guide" and "Decisions" sections in Markdown, Notion ZIP and print (task-list checklist, tables)
- [x] E2E `m10-decisions.spec.ts` (6); QUALITY.md limitations
- [x] Docs: ARCHITECTURE, FLOWS §9, CONVENTIONS (`InlineCode`, type), DECISIONS D39–D41
- Found on the way: Prisma / JDBC / Django `ENGINE` / `mysqli` databases were invisible (now `datastores`); the git stage
  ran after onboarding (so ownership never showed up; stage order fixed); the progress stepper gained a "Decisions" step

**Follow-ups**
- [ ] Read more config for databases and runtimes: Rails `database.yml`, `DATABASE_URL`, compose images, `.nvmrc` / `.tool-versions`, CI steps
- [ ] Decisions over time from git (when a framework/ORM first appeared, via the snapshots)
- [ ] Mark an ADR whose technology is no longer in the code ("documented but not found") instead of the generic "not checked" note
- [ ] Let the owner add notes to a decision (would need user-written data in IndexedDB)

## U4: Help manual on the Home page + U3 slice 4 (planned)

Added 2026-11-20 at the owner's request, **before M11**. Two parts, built and reviewed as one phase. Progress is
ticked below; slice numbers refer to "Proposed order".

### Part A: the help manual (lives on the introductory page only)

**Goal.** Someone who has never used imex can learn, from the first page alone: what each page is for, how to use it
to understand a codebase, how to read what it shows and how far to trust it, and what every term in the app means.
The manual is **only on Home**: no help links or panels inside project views (the logo/Home link brings you back to it
from an open project). Plain English, no jargon without a definition.

**Home layout, rearranged (top to bottom)**
1. Hero (text left; the animated graph illustration from Part B on the right) → drop zone → "Try a sample project".
   Unchanged in purpose: a first-time visitor can start analysing without scrolling.
2. Stored projects (returning users want these next), then settings.
3. A slim **in-page navigation bar** (sticky while the manual is on screen): *Quick start · Reading a codebase ·
   Pages · Terms · Shortcuts · Privacy & limits*. Anchor links, smooth scroll only when motion is allowed.
4. **The manual**, two columns from 1100 px up (sticky table of contents with scroll-spy on the left, content on the
   right), one column below with each page entry collapsible (`<details>`, keyboard-friendly). Same Page/Card kit,
   tokens and type as the rest of the app, light and dark.

**Manual content (outline)**
- **Quick start**: what to drop (folder, ZIP, one file → File Mode; include `.git` for history), what the progress
  stepper means, where to look first (Orientation, then Onboarding), how to open source from any file link.
- **Reading a codebase with imex**: short routes by goal. *I just joined the team* → Onboarding → Orientation → Flows →
  Data → Decisions. *Can I change this safely?* → Impact → Dependencies → History. *What is risky here?* → Health →
  hotspot map → History. *Hand it over / write it up* → Export.
- **Page by page** (all 13 pages plus File Mode). Each entry has the same shape: *what it shows · the question it
  answers · how to use it (click paths, filters, controls) · how to read it (what a healthy vs worrying picture looks
  like) · how sure it is (which confidence levels appear) · limits*. Pages: Orientation, Onboarding, System map, Flows,
  Data, Decisions, Dependencies, Health, Impact, History, Symbols, Search, Export. Small inline SVG schematics (token
  colours, no screenshots, which go stale) show what a treemap, matrix, hotspot map, blast radius or ER card looks like.
- **Terminology** (searchable A–Z, each term: plain definition, where it appears, why it matters): confidence
  (`resolved` / `heuristic` / `unresolved`), analysis levels L0 / L1 / L2, File Mode, coverage, notice, entry point,
  route, handler, middleware, role, symbol, import, fan-in / fan-out / instability, circular dependency, god module,
  layering violation, dead export, clone, hotspot (churn × complexity), churn, co-change, hidden coupling, bus factor,
  snapshot / time-travel, blast radius (affected files, entries, tests), dependency matrix, ER diagram, decision record
  (ADR), decision category, glossary term, reading path.
- **Controls and shortcuts**: `/` focus filter or open Search, ↑/↓ in lists, graph controls (zoom, fit, focus, path
  finder, colour/size by, export), source panel, theme toggle, reduced motion, export formats, settings (ignore
  patterns, retention).
- **Privacy and limits**: what stays in the browser, what is stored (IndexedDB, retention), how to delete it; why a
  result can be wrong (static analysis, heuristics) and when to doubt it; troubleshooting (nothing found, everything
  heuristic, no history, big repos).

**How it is built (to keep it correct)**
- [x] Content is **data, not JSX**: one typed module (`src/ui/help/content.ts`: sections, page entries, terms) rendered
      by `src/ui/help/HelpManual.tsx` (renderer: slice 2), so it can be tested, searched and kept in one place (D42)
- [x] A term is defined once; the same wording backs the in-app confidence tooltips (`CONFIDENCE_HELP`, a test compares them)
- [x] **Drift guards** (`tests/unit/u4-manual.test.ts`, 12 tests): a page in `TABS` with no manual entry, an entry for a page
      that no longer exists, a documented control or example `data-testid` missing from the UI code, a quoted threshold that
      differs from the code, a second wording of the confidence levels, placeholder text or em dashes
- [x] CONVENTIONS and the Definition of Done get one line: "new page, control or term → add it to the Home manual"
- [x] Each page entry ends with a short worked example on the sample project; `u4-manual.spec.ts` opens the sample, follows
      each example's actions via `data-testid`s and checks the stated result is on screen (the File Mode one drops a single file).
      Writing them found one wrong claim in the text (`npm install` is heuristic, only `npm start` is copied from the manifest)
- [x] Every other claim in the manual was checked against the code or the running app (controls, categories, thresholds,
      keyboard, settings, storage). One more mismatch found that way: the Decisions category order. Still judgement, not tested:
      the "healthy / worth a closer look" guidance on each page (QUALITY.md)
- Found on the way (slice 2/4): the scroll-spy first used IntersectionObserver and highlighted the section *above* the
  one you had jumped to (an edge-touching element counts as intersecting); now "last element whose top passed a reading
  line", asserted exactly in e2e. The U2 keyboard test was flaky (pressing `/` before the View Transition swapped the
  page hit the previous page's filter); it now waits for the tab to be current
- [x] Manual works with no external requests, in light and dark, at 820 px (section bar instead of the contents column,
      no horizontal scroll) and keyboard-only (entries are `<details>`); the navigation and entries have accessible names
      and `data-testid`s. Reduced motion: smooth scrolling is switched off (`reducedMotion()`)

### Part B: U3 slice 4 (moved here, unchanged scope) ✅
- [x] Home hero illustration (`HeroGraph.tsx`): a small graph that assembles itself once (nodes pop, solid edges draw,
      dashed/dotted edges fade in, same confidence encoding as the real map); inline SVG, token colours, static under
      reduced motion, hidden below `md`
- [x] Empty-state illustrations (`illustrations.tsx`, `Empty art=…`): no history, no data model, no entry points, no findings
- [x] Logo micro-interaction: the arrows swap rows on hover and keep swapping while an analysis runs (CSS only)
- [x] Performance check: `scripts/synthetic.mjs` + `npm run gen:synthetic` + `npm run bench:scale` (Node, per phase) and
      `u3-perf.spec.ts` (opt-in, Chromium frame times on 10 000 files). Over budget at first: zoom (250 ms) and focus
      (1.4 s). Fixed with caps above 200 nodes (texture + hidden edges while panning, no opacity transition, unrelated
      edges dropped on focus, D43): zoom/pan/treemap drill now 16.8 ms steady state. **Still over budget: focus a node on a
      500-node map (0.8–1 s worst frame in software painting)**, listed under M12. Numbers in QUALITY.md
- [x] E2E: `u3-visuals.spec.ts` extended (hero, empty art, logo, reduced motion); unit `u4-art.test.ts`
- [x] Docs: CONVENTIONS (decoration + large-graph rule), ARCHITECTURE (`src/ui/help`, hero, illustrations, scripts),
      DECISIONS D42 (manual on Home, content as data) and D43 (large graphs, decoration), QUALITY (scale, frame times, limits)
- Found on the way: **a ZIP with thousands of small entries was rejected** ("Maximum call stack size exceeded"; fflate's
  streaming unzipper recurses once per entry inside one chunk). Fixed by feeding it 16 KB slices, with a regression test
- [x] The new pictures were checked in light and dark (hero, schematics, empty-state art); the owner sees them in the running app

### Proposed order (one commit + push per slice, one owner review at the end)
1. ✅ **Content first**: the full text of the manual as `content.ts`. The text is one data file, so the owner's edits stay cheap
   at the final review (it was not held back for a separate text review)
2. ✅ **Home layout + manual rendering** (section bar / sticky contents with scroll-spy, collapsible entries, terminology
   search, schematics). On wide screens the contents column replaces the section bar (D42 note: showing both was redundant)
3. ✅ **U3 slice 4** (hero illustration, empty states, logo, performance numbers and caps)
4. ✅ **Tests, drift guards, docs, phase review** (walkthrough at http://localhost:5173; owner review pending)

### Decisions (owner answered 2026-11-20)
1. **Mono face: Geist Mono**, as it is now. No font change in U4.
2. **Manual shape: one scrolling section on Home** with a sticky contents list (no separate Guide view).
3. **Illustrations: drawn inline SVG diagrams** (token colours, light/dark, no screenshots).
4. **Page entries: one short worked example per page**, using the bundled sample project (`sample-express-api`).
   Each example is a few lines ("open Flows, pick POST /api/orders, you see…") and is checked against the real app.

## M11: AI Q&A (BYO key) + AI-enhanced summaries ❌ dropped (D45)

Kept for reference only; not planned.

Needs an explicit privacy design first. This is the only feature that may send data off the machine.

- [ ] DECISIONS entry: provider(s) (default Anthropic, latest Claude model), key storage (memory-only vs IndexedDB,
      opt-in), what is sent (retrieved snippets only, never the whole repo), a preview of the outgoing context
- [ ] Settings: add/remove key, provider/model, "send nothing" default. The header privacy pill switches to an
      "AI on: snippets are sent to <provider>" state whenever AI is enabled
- [ ] Retrieval: question → `SearchIndex` + graph neighbourhood → bounded context with file:line citations
- [ ] Q&A panel: streaming answer, every claim cites `FileLink`s; label AI output distinctly from static facts
- [ ] AI-enhanced summaries (Orientation, module descriptions) clearly marked as AI-generated, with static fallback
- [ ] Service worker: confirm cross-origin AI requests bypass cache; offline still works with AI off
- [ ] Tests with a mocked provider (unit + e2e); no real key in CI

## M12: Scale hardening, robustness, performance, polish ✅ (review pending)

Started 2026-12-01 after the owner approved U4 and dropped M11. One commit + push per slice, one owner review at the end.

**Slice 0: rename to amoeba** ✅
- [x] Everything user-visible says amoeba (title, header, manual, reports, download names); theme and onboarding keys
      fall back to the imex/c-ray keys; DB name unchanged (D44). M11 dropped, manual's privacy section updated (D45)

**Slice 1: robustness** ✅ (input that is broken, hostile or huge must degrade into a notice, never a crash or a hang)
- [x] Zip bomb guard: an entry is stopped once it inflates past the per-file cap, and the archive once inflated bytes
      pass 2 × the analysis budget, whatever the headers claim (D46)
- [x] Malformed ZIPs: truncated (keeps what was read), random bytes, empty and directories-only (clear errors), one
      corrupt entry among good ones (skipped as `read-error`), a corrupt `.git` entry (history off, not half kept)
- [x] Binary disguised as text (`.ts` full of NULs), invalid UTF-8 (read as Windows-1252), UTF-16 with BOM (decoded),
      100-level and 2 000-level deep directories, a file over the cap, a 200 000-character line, a 60 000-line file
- [x] Storage quota exceeded: sources dropped first, then a retried save, then an in-session notice (unit with a
      failing fake IndexedDB; e2e with Chromium's quota override, since saving runs in the worker)
- [x] Worker crash mid-run and cancel mid-run (e2e): back to Home (error banner for the crash), a second run works.
      Cancel got `data-testid="progress-cancel"`
- [x] Tests `m12-robustness.test.ts` (15) / `m12-robustness.spec.ts` (4); limits in QUALITY.md; manual "When
      something is missing" covers damaged ZIPs and encodings
- Found on the way: a single corrupt ZIP entry or a cut-off download used to fail the whole archive; UTF-16 sources
  were skipped as binary; Latin-1 sources lost their accented characters

**Slice 2: scale + performance** ✅
- [x] Scale benchmark at 1k / 10k / 50k / 100k files with stored IndexedDB size: linear, 38.7 s and 253 MB at 100k in
      Node; 50k ready in 13–16 s in Chromium (QUALITY.md)
- [x] System map focus: the reported 0.8–1 s was the harness double-tapping folders; with that fixed plus a light focus
      above 200 nodes it is 83–133 ms. "Expand all" on a folder wider than the budget showed 3 nodes at 50k: now a
      "+ N more" node, and a one-pass budget loop (D47)
- [x] Git stage on 5k+ files with long history: synthetic 6 000-file / 1 500-commit repo (`gen:git-history`); found and
      worked around isomorphic-git never caching pack objects (12.9 → 7.3 s for 500 commits, same live heap; D48)
- [x] UI-thread helpers profiled on 50k (page tour in `u3-perf`): dependency matrix and export sections moved to the
      worker and made cheaper; long tables stay capped (renames capped at 500) instead of virtualised (D47)
- [x] Tests `m12-scale.test.ts` (wide folders, budget at 50k, LRU, packed repo = planted truth), `m12-scale.spec.ts`
      (a 300-folder project opens on the map with a "+ more" group; export preview from the worker); docs, manual (map limits)
- Follow-ups:
  - [ ] System map first layout at 50k files is 98–141 ms once per visit (Cytoscape layout on the UI thread)
  - [ ] Report the `readDepth` / `offsetCache` bug to isomorphic-git (D48) and drop `packcache.ts` once fixed upstream
  - [ ] The parse cache is the biggest stored record (106 MB at 100k); consider not storing it above some size

**Slice 3: browsers, polish, release** ✅
- [x] Browser matrix: the whole suite in Chromium, Firefox and WebKit (`BROWSERS=all`), 173 passed, 10 skipped; folder picking both
      ways, nested workers (`m12-browsers.spec.ts`). Fixed: WebKit's silent worker death (heartbeat + watchdog, D49) and
      its ignored smooth scroll in the manual. Test fixes: no Cytoscape objects returned from `page.evaluate`; PDF only in Chromium
- [x] Deploy guide `docs/DEPLOY.md` with a strict CSP that `m12-deploy.spec.ts` verifies in all three engines (inline
      theme script moved to `public/theme-boot.js`)
- [x] README screenshots (`docs/screenshots/`, regenerated by `SHOTS=1 npx playwright test docs-screenshots`)
- Follow-ups (owner's call):
  - [ ] System map first view: fitting a small project lands below label-readable zoom (0.2–0.6); a "readable fit"
        (zoom to ≥ 0.6 and centre) would show labels but only part of the graph
  - [ ] A real Safari run (Playwright WebKit is close, not identical)
  - [x] Logo: new amoeba mark (D50)

## U2: Visual redesign + rename to imex ✅

Approved direction (D27): warm palette, everything in Geist Mono, terracotta accent, role colours.
Reference mockup: [docs/design/u2-mockup.html](design/u2-mockup.html) (open it in a browser; ☾ toggles dark mode).
Build in slices, each with a phase review.

**Slice 1: Tokens, type, icons**
- [x] Replace the tokens in `src/index.css` with the mockup palette. Surfaces now mean: `--bg` page, `--bg2` raised,
      `--bg3` hover/chips, `--bg4` tracks; new `--line2`, `--accent-hover`, `--accent-text` (accent as text, AA)
- [x] Role tokens `--r-route/service/model/test/int/config`, radius scale `--r-sm/md/lg` (8/12/16), `.label`
- [x] Geist Mono bundled via `@fontsource/geist-mono` (latin + latin-ext, 400/500/600); the only typeface
- [x] `lucide-react` icons (nav, theme toggle, privacy pill, close buttons)
- [x] CONVENTIONS § UI: tokens, type scale, role colours, label style, components

**Slice 2: App shell + kit**
- [x] Top bar (logo mark, privacy pill, round theme button), sidebar (icons, mono group labels, raised selected item, counts)
- [x] `kit.tsx`: `Page`/`PageHeader` (eyebrow from `PageGroup`, large title), `Card` (16 px radius, header row, `flush`),
      `Stat` (big number + `Sparkline`), `Badge`/`RoleBadge`, `ConfBadge` (mono), `Chip`, `RiskBar`, `Skeleton`,
      buttons (dark primary, accent CTA, round)
- [x] Tables: mono uppercase headers, file paths with dimmed directory (`PathText`, wraps at `/`), risk bars
      (`RiskBar`: hotspots, co-change score, instability, impact risk)
- [x] Skeleton loaders (app start, source panel, map preview, `Pending`); empty states with a title and next step

**Slice 3: Diagrams**
- [x] `Graph.tsx`: all colours from CSS tokens at runtime (`cssVar`), restyled in place on theme change
- [x] Nodes: role dot (SVG background), name + subtitle (role · size), soft folder boxes with mono uppercase labels
      (centred above the box: Cytoscape can't left-align compound labels inside), dashed + dimmed unresolved nodes
- [x] Focus mode: tapping a node highlights its neighbourhood in accent, fades the rest; edge-count pills
- [x] Right-angle (taxi) edges for ELK layouts; solid / dashed / dotted = resolved / heuristic / unresolved
- [x] Overlays: zoom + fit controls, legend (role colours present + edge styles), minimap (click/drag to pan);
      dot-grid canvas; label level-of-detail (`min-zoomed-font-size`); canvas waits for Geist Mono to load
- [x] Mermaid: `base` theme with `themeVariables` from tokens and Geist Mono (export/print still SVG)

**Slice 4: Views**
- [x] Home: hero, drop zone with icon, feature strip, **Try a sample project** (bundled `express-mongoose` fixture,
      lazy chunk, `sample-project` test id)
- [x] Restyle every view (Orientation, System map, Flows, Data, Symbols, Health, Deps, Impact, History, Export, Search):
      chips for filters, role badges, `.label` subheads, sparklines from git snapshots (Orientation, History)
- [x] Full-bleed views (System map, Flows) use `PageHeader` (eyebrow, title, intro) above the canvas/list

**Rename C-Ray → imex** (imex = import/export)
- [x] UI strings, `<title>`, favicon, `index.html`, `package.json` name, `vite.config.ts` (plugin + SW cache), README, CLAUDE.md, docs
- [x] Export headers/filenames in `src/core/report.ts` and `ExportView.tsx` (`<project>-imex.md`, `<project> imex report/`)
- [x] IndexedDB name kept as `c-ray` so saved projects survive; theme key `imex-theme` with fallback (D33);
      `m1-persistence.spec.ts` comments why

**Carried over from the old U2 list**
- [x] Responsive: icon-rail nav below 900 px; source panel as overlay below 1100 px (e2e at 820 px)
- [x] `Graph.tsx`: no hard-coded colours (tokens at runtime, D35)
- [x] Keyboard: ↑/↓/Home/End in the Flows and Data lists (`listKeys`), `/` focuses the view's filter or opens Search
- [x] Home: richer empty state + sample project
- [x] Contrast audit of all token pairs in both themes: `npm run audit:contrast`, all AA (D34, QUALITY.md)
- [x] Consistent page headers for full-bleed views

**Tests:** `tests/e2e/u2-ui.spec.ts` (branding + sample, theme key migration, keyboard, graph controls + focus mode,
narrow layout), renames e2e in `m9-history.spec.ts`. Suites: 164 unit (+1 opt-in bench), 25 e2e, all passing.

**Follow-ups**
- [ ] README screenshots (M12, now that the look is final)
- [ ] Phone-width layouts for the dense tables (card lists instead of tables) if mobile use matters
- [ ] Keyboard focus mode for graphs (Tab through nodes, Enter to focus) — today focus is mouse/touch only

---

## Backlog / ideas (unscheduled)

- [ ] Show `analysis.timings` per stage somewhere (debug panel) to help performance work
- [ ] Compare two stored projects (or two analyses of the same project) side by side
- [ ] More languages for L2-grade precision (e.g. Python via a type-inference pass)

## Known issues

Add bugs here with a one-line repro.

- [x] **Check:** `marked` does not sanitize link URLs (2026-11-19). **It could:** the project name (folder/ZIP
      name or `package.json` name) reached the Orientation summary unescaped, so `[x](javascript:…)` became a live link
      in the preview. Fixed twice: the report escapes the summary, and `src/ui/markdown.ts` drops unsafe link/image
      schemes (entity/whitespace/case obfuscation included). Tests in `m8-export.test.ts`
