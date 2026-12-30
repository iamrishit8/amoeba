// GitHub Wrapped (M13): the one page that goes online (D51). Form, what will be requested, progress in plain words,
// and for now a plain table of the year's numbers. Nothing is sent before Generate, and nothing is stored.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { fetchYear } from '../../core/wrapped/github';
import { parseLogin } from '../../core/wrapped/input';
import { computeMetrics } from '../../core/wrapped/metrics';
import { summarise } from '../../core/wrapped/summary';
import { WrappedError, type ProblemKind, type Progress, type WrappedData } from '../../core/wrapped/types';
import { avatarSrc, githubFetch } from '../../net/github';
import { Card, ConfBadge, Page } from '../kit';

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

function Results({ data }: { data: WrappedData }) {
  const [noPicture, setNoPicture] = useState(false);
  const src = avatarSrc(data.profile.avatarUrl);
  const metrics = useMemo(() => computeMetrics(data), [data]);
  const soFar = metrics.soFar ? ' so far' : '';
  return (
    <Card
      testId="wrapped-results"
      flush
      title={
        <span className="flex items-center gap-3">
          {src && !noPicture && <img src={src} alt="" width={32} height={32} crossOrigin="anonymous" referrerPolicy="no-referrer" className="rounded-full" onError={() => setNoPicture(true)} />}
          <span data-testid="wrapped-name">{data.profile.name ?? data.login}</span>
          <span className="faint font-mono text-[12px]">@{data.login} · {data.year}{soFar}</span>
        </span>
      }
    >
      {data.stopped && (
        <p className="border-b border-[var(--line)] px-5 py-3 text-[13px] text-[var(--warn)]" data-testid="wrapped-partial">
          Incomplete: {data.stopped.message}
        </p>
      )}
      {metrics.quiet ? (
        <p className="p-5 muted" data-testid="wrapped-no-activity">
          GitHub shows no public commits, pull requests or issues by {data.login} in {data.year}. Try another year. Work in private repositories is not visible this way.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl" data-testid="wrapped-table">
            <thead>
              <tr><th>What</th><th>{data.year}</th><th>How sure</th></tr>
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
      {data.notices.length > 0 && (
        <ul className="space-y-1 border-t border-[var(--line)] px-5 py-3 text-[12.5px] muted" data-testid="wrapped-notices">
          {data.notices.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </Card>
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
  const [data, setData] = useState<WrappedData | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const run = useRef<Run | null>(null);

  // leaving the page stops the requests
  useEffect(() => () => run.current?.abort.abort(), []);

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
    setData(null);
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
      setData(result);
      finish();
    } catch (err) {
      if (run.current !== mine) return;
      setProblem(err instanceof WrappedError ? { kind: err.kind, message: err.message } : { kind: 'github', message: `Something went wrong: ${(err as Error).message}` });
      finish();
    }
  };

  const showWhatWeHave = () => {
    const mine = run.current;
    const partial = mine?.latest();
    if (!mine || !partial) return;
    mine.abort.abort();
    setData({ ...partial, stopped: { kind: 'stopped', message: 'Stopped before everything was fetched.' } });
    finish();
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
        </form>
        <p className="mt-4 text-[12.5px] muted" data-testid="wrapped-requests">
          This page is the one part of amoeba that goes online. Generate asks <span className="mono">api.github.com</span>, straight from this browser, for the public profile,
          repositories and commits of that user, and pull request and issue counts, for {year} and {year - 1}. The profile picture comes from <span className="mono">avatars.githubusercontent.com</span>.
          GitHub sees the username and your IP address. Nothing from projects you have analysed is sent, and nothing is stored.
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

      {data && <Results data={data} />}
    </Page>
  );
}
