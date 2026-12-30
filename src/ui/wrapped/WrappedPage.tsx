// GitHub Wrapped (M13): the one page that goes online (D51). Form, what will be requested, progress in plain words,
// the saved stories, the player (Player.tsx) and, under it, the year's numbers in plain words. Nothing is sent before
// Generate; only computed metrics are stored, in this browser.
import { Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { buildWrapped, type Wrapped } from '../../core/wrapped/build';
import { exampleMetrics } from '../../core/wrapped/data/example';
import { KEYS } from '../../core/wrapped/data/genres';
import { WORLDS } from '../../core/wrapped/data/worlds';
import { fetchYear } from '../../core/wrapped/github';
import { parseLogin } from '../../core/wrapped/input';
import { computeMetrics, type Metrics } from '../../core/wrapped/metrics';
import { summarise } from '../../core/wrapped/summary';
import { WrappedError, type ProblemKind, type Progress, type WrappedData } from '../../core/wrapped/types';
import { deleteWrapped, listWrapped, loadWrapped, saveWrapped, type WrappedMeta } from '../../db/db';
import { avatarSrc, githubFetch } from '../../net/github';
import { Card, ConfBadge, Page } from '../kit';
import Player from './Player';

/** GitHub launched in 2008. In January the year just ended is the one people want. */
const NOW = new Date();
const DEFAULT_YEAR = NOW.getMonth() === 0 ? NOW.getFullYear() - 1 : NOW.getFullYear();
const YEARS = Array.from({ length: NOW.getFullYear() - 2007 }, (_, i) => NOW.getFullYear() - i);

interface Problem {
  kind: ProblemKind | 'input';
  message: string;
}

function progressText(p: Progress, login: string): string {
  if (p.step === 'profile') return `Looking up ${login}…`;
  if (p.step === 'totals') return 'Counting commits, pull requests and issues…';
  if (p.step === 'repos') return 'Reading the list of repositories…';
  if (p.step === 'languages') return 'Looking up languages…';
  return `${p.done.toLocaleString('en-US')} of ${(p.total ?? p.done).toLocaleString('en-US')} commits`;
}

function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <p className="text-[13px]" data-testid="wrapped-countdown">
      GitHub’s limit for anonymous requests is reached. Continuing in{' '}
      <span className="tnum font-mono">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>.
    </p>
  );
}

const noteName = (midi: number) => `${KEYS[midi % 12]}${Math.floor(midi / 12) - 1}`;

/** What the story looks and sounds like, in words. */
function StoryFacts({ w }: { w: Wrapped }) {
  const { persona, identity, score, story } = w;
  const facts: [string, string, string][] = [
    ['palette', 'Palette', identity.palette.name],
    ['world', 'World', WORLDS[identity.world].name],
    ['genre', 'Music', `${score.genreName}, ${score.bpm} BPM, ${KEYS[score.key]} ${score.scale}`],
    ['slides', 'Slides', `${story.slides.length} in ${Math.round(story.seconds)} s: ${story.slides.map((s) => s.id).join(', ')}`],
    ['notes', 'Melody, week by week (– is a rest)', score.melody.map((n) => (n === null ? '–' : noteName(n))).join(' ')],
  ];
  return (
    <Card testId="wrapped-identity" title="Your story">
      <div data-testid="wrapped-persona">
        <p className="text-[15px] font-medium">{persona.name} <ConfBadge c={persona.conf} /></p>
        <p className="text-[13px]">{persona.line}</p>
        <p className="muted text-[12.5px]">Because {persona.evidence}.</p>
      </div>
      <dl className="mt-4 space-y-2 text-[13px]">
        {facts.map(([id, label, value]) => (
          <div key={id}>
            <dt className="label">{label}</dt>
            <dd className="[overflow-wrap:anywhere]" data-testid={`wrapped-${id}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** `picture` is false for a reopened story: showing it would be a request nobody asked for. */
function Results({ metrics, picture, example }: { metrics: Metrics; picture: boolean; example: boolean }) {
  const [noPicture, setNoPicture] = useState(false);
  const src = picture ? avatarSrc(metrics.avatarUrl) : null;
  const soFar = metrics.soFar ? ' so far' : '';
  const wrapped = useMemo(() => buildWrapped(metrics), [metrics]);
  // the story is what was asked for: it opens by itself, and the numbers wait underneath
  const [playing, setPlaying] = useState(true);
  return (
    <>
    {wrapped && playing && <Player wrapped={wrapped} picture={src} onClose={() => setPlaying(false)} />}
    {example && (
      <p className="card px-5 py-3 text-[13px]" data-testid="wrapped-example-note">
        This is an example. The person, the repositories and every number are invented, nothing was requested, and it is not saved.
      </p>
    )}
    {wrapped && (
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-accent" onClick={() => setPlaying(true)} data-testid="wrapped-play"><Play aria-hidden="true" size={14} /> Play the story</button>
          <span className="muted text-[12.5px]">{wrapped.story.slides.length} slides, {Math.round(wrapped.story.seconds)} seconds.</span>
        </div>
      </Card>
    )}
    <Card
      testId="wrapped-results"
      flush
      title={
        <span className="flex items-center gap-3">
          {src && !noPicture && <img src={src} alt="" width={32} height={32} crossOrigin="anonymous" referrerPolicy="no-referrer" className="rounded-full" onError={() => setNoPicture(true)} />}
          <span data-testid="wrapped-name">{metrics.name ?? metrics.login}</span>
          <span className="faint font-mono text-[12px]">@{metrics.login} · {metrics.year}{soFar}</span>
        </span>
      }
    >
      {metrics.stopped && (
        <p className="border-b border-[var(--line)] px-5 py-3 text-[13px] text-[var(--warn)]" data-testid="wrapped-partial">
          Incomplete: {metrics.stopped}
        </p>
      )}
      {metrics.quiet ? (
        <p className="p-5 muted" data-testid="wrapped-no-activity">
          GitHub shows no public commits, pull requests or issues by {metrics.login} in {metrics.year}. Try another year. Work in private repositories is not visible this way.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="wrapped-table">
            <thead>
              <tr><th>What</th><th>{metrics.year}</th><th>How sure</th></tr>
            </thead>
            <tbody>
              {summarise(metrics).map((r) => (
                <tr key={r.id} data-testid={`wrapped-row-${r.id}`}>
                  <td>{r.label}{r.note && <div className="faint text-[12px]">{r.note}</div>}</td>
                  <td className="tnum [overflow-wrap:anywhere]" data-testid="wrapped-value">{r.value ?? <span className="faint">unknown</span>}</td>
                  <td><ConfBadge c={r.conf} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {metrics.notices.length > 0 && (
        <ul className="space-y-1 border-t border-[var(--line)] px-5 py-3 text-[12.5px] muted" data-testid="wrapped-notices">
          {metrics.notices.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </Card>
    {wrapped && <StoryFacts w={wrapped} />}
    </>
  );
}

interface Run {
  abort: AbortController;
  latest: () => WrappedData | null;
}

export default function WrappedPage() {
  const [input, setInput] = useState('');
  const [year, setYear] = useState(DEFAULT_YEAR);
  const [running, setRunning] = useState<{ login: string; progress: Progress; hasData: boolean } | null>(null);
  const [shown, setShown] = useState<{ metrics: Metrics; picture: boolean; example?: boolean; opened: number } | null>(null);
  const [saved, setSaved] = useState<WrappedMeta[]>([]);
  const [problem, setProblem] = useState<Problem | null>(null);
  const run = useRef<Run | null>(null);

  // leaving the page stops the requests
  useEffect(() => () => run.current?.abort.abort(), []);

  // without storage the page still works, it just forgets
  const refresh = () => listWrapped().then(setSaved, () => {});
  useEffect(() => void refresh(), []);

  const show = async (data: WrappedData) => {
    const metrics = computeMetrics(data);
    setShown({ metrics, picture: true, opened: Date.now() });
    if (metrics.quiet) return;
    await saveWrapped(metrics).then(refresh, () => {});
  };
  const reopen = async (key: string) => {
    const metrics = await loadWrapped(key).catch(() => undefined);
    if (!metrics) return;
    setProblem(null);
    setShown({ metrics, picture: false, opened: Date.now() });
  };
  const forget = async (s: WrappedMeta) => {
    await deleteWrapped(s.key).catch(() => {});
    setShown((now) => (now && now.metrics.login.toLowerCase() === s.login.toLowerCase() && now.metrics.year === s.year ? null : now));
    await refresh();
  };

  const finish = () => {
    run.current = null;
    setRunning(null);
  };
  const cancel = () => {
    run.current?.abort.abort();
    finish();
  };

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseLogin(input);
    setShown(null);
    if (!parsed.ok) return setProblem({ kind: 'input', message: parsed.error });
    setProblem(null);
    run.current?.abort.abort();
    const mine: Run = { abort: new AbortController(), latest: () => null };
    run.current = mine;
    setRunning({ login: parsed.login, progress: { step: 'profile', done: 0, total: null, waitingUntil: null }, hasData: false });
    try {
      const result = await fetchYear(parsed.login, year, {
        fetch: githubFetch,
        signal: mine.abort.signal,
        onProgress: (progress, snapshot) => {
          if (run.current !== mine) return;
          mine.latest = snapshot;
          // the profile alone is not worth showing: wait for the first count
          const hasData = progress.step !== 'profile' && snapshot()?.counts.commitHits != null;
          setRunning({ login: parsed.login, progress, hasData });
        },
      });
      if (run.current !== mine) return;
      finish();
      await show(result);
    } catch (err) {
      if (run.current !== mine) return;
      setProblem(err instanceof WrappedError ? { kind: err.kind, message: err.message } : { kind: 'github', message: `Something went wrong: ${(err as Error).message}` });
      finish();
    }
  };

  /** An invented year, built here: no request, nothing stored. */
  const showExample = () => {
    cancel();
    setProblem(null);
    setShown({ metrics: exampleMetrics(), picture: false, example: true, opened: Date.now() });
  };

  const showWhatWeHave = () => {
    const mine = run.current;
    const partial = mine?.latest();
    if (!mine || !partial) return;
    mine.abort.abort();
    finish();
    void show({ ...partial, stopped: { kind: 'stopped', message: 'Stopped before everything was fetched.' } });
  };

  return (
    <Page title="GitHub Wrapped" intro="A year on GitHub, from public activity. Enter a username or a profile link.">
      <Card>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => void generate(e)} data-testid="wrapped-form">
          <label className="min-w-0 flex-1 basis-[240px]">
            <span className="label mb-1 block">Username or profile link</span>
            <input className="input w-full" value={input} onChange={(e) => setInput(e.target.value)} placeholder="github.com/name" autoComplete="off" spellCheck={false} data-testid="wrapped-input" />
          </label>
          <label>
            <span className="label mb-1 block">Year</span>
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))} data-testid="wrapped-year">
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <button type="submit" className="btn btn-accent" disabled={running !== null} data-testid="wrapped-generate">Generate</button>
          <button type="button" className="btn" onClick={showExample} data-testid="wrapped-see-example">See an example</button>
        </form>
        <p className="mt-4 text-[12.5px] muted" data-testid="wrapped-requests">
          This page is the one part of amoeba that goes online. Generate asks <span className="mono">api.github.com</span>, straight from this browser, for the public profile,
          repositories and commits of that user, and pull request and issue counts, for {year} and {year - 1}. The profile picture comes from <span className="mono">avatars.githubusercontent.com</span>.
          GitHub sees the username and your IP address. Nothing from projects you have analysed is sent. The computed numbers, with the few words
          and messages among them, are saved in this browser so a story can be reopened and deleted here; the list of commits is not kept.
        </p>
      </Card>

      {running && (
        <Card testId="wrapped-progress">
          <div role="status" aria-live="polite">
            {running.progress.waitingUntil ? <Countdown until={running.progress.waitingUntil} /> : <p className="text-[13px]" data-testid="wrapped-step">{progressText(running.progress, running.login)}</p>}
          </div>
          {running.progress.total ? (
            <div className="bar mt-3 max-w-[420px]"><span style={{ width: `${Math.min(100, (running.progress.done / running.progress.total) * 100)}%`, background: 'var(--accent)' }} /></div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={cancel} data-testid="wrapped-cancel">Cancel</button>
            <button type="button" className="btn" onClick={showWhatWeHave} disabled={!running.hasData} data-testid="wrapped-show">Show me what you have</button>
          </div>
        </Card>
      )}

      {problem && (
        <div role="alert" className="card p-5 text-[var(--bad)]" data-testid="wrapped-error" data-kind={problem.kind}>
          {problem.message}
        </div>
      )}

      {shown && <Results key={`${shown.metrics.login}:${shown.metrics.year}:${shown.opened}`} metrics={shown.metrics} picture={shown.picture} example={shown.example ?? false} />}

      {saved.length > 0 && (
        <Card testId="wrapped-saved" title="Saved in this browser">
          <ul className="space-y-2">
            {saved.map((s) => (
              <li key={s.key} className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="wrapped-saved-item">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {s.name ?? s.login} <span className="faint font-mono text-[12px]">@{s.login} · {s.year}{s.incomplete ? ' · incomplete' : ''}</span>
                </span>
                <button type="button" className="btn" onClick={() => void reopen(s.key)} disabled={running !== null} data-testid="wrapped-open">Open</button>
                <button type="button" className="btn btn-danger" onClick={() => void forget(s)} data-testid="wrapped-delete">Delete</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
