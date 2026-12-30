// M13 phase 7: private repository names are hidden unless asked for, private messages are never quoted or kept, and
// what is saved contains neither.
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildWrapped } from '../../src/core/wrapped/build';
import { slideText } from '../../src/core/wrapped/content';
import { CARDS, drawCard, fileName, type CardShape } from '../../src/core/wrapped/draw/card';
import { drawFrame, settledTime } from '../../src/core/wrapped/draw/frame';
import { fetchYear } from '../../src/core/wrapped/github';
import { computeMetrics, type Metrics } from '../../src/core/wrapped/metrics';
import { hasPrivateNames, redact } from '../../src/core/wrapped/privacy';
import { summarise } from '../../src/core/wrapped/summary';
import { loadWrapped, saveWrapped, wrappedKey } from '../../src/db/db';
import { recorder } from '../wrapped-canvas';
import { loadTruth, loadUser, mockGitHub } from '../wrapped-mock';

const TOKEN = 'github_pat_INVENTED0000000000000000000000';
const truth = loadTruth<{ login: string; privateText: string[]; publicRepo: string }>('private');
const NAMES = ['quetzal', 'nightfall', 'obsidian'];
const MESSAGES = ['zanzibar', 'wombat', 'marmalade', 'embargo', 'salary'];

async function metrics(noGraphql = false): Promise<Metrics> {
  const mock = mockGitHub(loadUser('private'), { token: { value: TOKEN, owner: truth.login }, noGraphql });
  return computeMetrics(await fetchYear(truth.login, 2025, { fetch: mock.fetch, token: TOKEN }), Date.UTC(2026, 5, 1));
}

/** Every word a story and the page can show. */
function shown(m: Metrics): string {
  const w = buildWrapped(m)!;
  const slides = w.story.slides.flatMap((s) => slideText(w, s.id));
  return JSON.stringify([slides, summarise(m), w.persona, m.notices]).toLowerCase();
}

const found = (text: string, words: string[]) => words.filter((w) => text.includes(w));

describe('private repositories', () => {
  it('are marked, and their messages are not in the metrics at all', async () => {
    const m = await metrics();
    expect(hasPrivateNames(m)).toBe(true);
    expect(found(JSON.stringify(m).toLowerCase(), MESSAGES)).toEqual([]);
    expect(m.privateMessages).toBe(true);
    // the 04:40 commit is private: the latest night is not it
    expect(m.messages.value?.latestNight).toBeNull();
  });

  it('are nameless unless asked for', async () => {
    const m = await metrics();
    expect(found(JSON.stringify(redact(m)).toLowerCase(), NAMES)).toEqual([]);
    expect(found(shown(redact(m)), [...NAMES, ...MESSAGES])).toEqual([]);
    expect(shown(redact(m))).toContain('a private project');
    expect(shown(redact(m))).toContain(truth.publicRepo);
    expect(found(shown(m), NAMES).length).toBeGreaterThan(0);
    expect(found(shown(m), MESSAGES)).toEqual([]);
  });

  it('are not drawn on any slide, card or file name, which the video is made of', async () => {
    const w = buildWrapped(redact(await metrics()))!;
    const r = recorder();
    w.story.slides.forEach((slide, i) => {
      drawFrame(r.ctx, w, slide.start + slide.duration - 0.05, {});
      drawFrame(r.ctx, w, settledTime(w, i), { still: true });
    });
    for (const shape of Object.keys(CARDS) as CardShape[]) drawCard(r.ctx, w, shape);
    const drawn = JSON.stringify([r.texts.map((t) => t.text), (Object.keys(CARDS) as CardShape[]).map((c) => fileName(w, c))]).toLowerCase();
    expect(drawn).toContain('private project');
    expect(found(drawn, [...NAMES, ...MESSAGES])).toEqual([]);
  });

  it('are marked also when GraphQL is refused', async () => {
    expect(found(shown(redact(await metrics(true))), [...NAMES, ...MESSAGES])).toEqual([]);
  });

  it('are never saved by name', async () => {
    await saveWrapped(await metrics());
    const stored = (await loadWrapped(wrappedKey(truth.login, 2025)))!;
    expect(found(JSON.stringify(stored).toLowerCase(), [...NAMES, ...MESSAGES, TOKEN.toLowerCase()])).toEqual([]);
    expect(stored.redacted).toBe(true);
    expect(hasPrivateNames(stored)).toBe(false);
  });
});
