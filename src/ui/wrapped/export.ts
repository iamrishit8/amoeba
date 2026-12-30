// The page's side of the video export (D58), loaded only when a video is asked for: asks the worker which format
// this browser can write, renders the music (workers cannot), then hands both to the worker.
import type { Wrapped } from '../../core/wrapped/build';
import { fileName } from '../../core/wrapped/draw/card';
import { FORMATS } from '../../core/wrapped/video';
import type { ExportReply, ExportRequest, Face } from '../../workers/wrapped-export.protocol';
import { renderScore } from './render';

export interface ExportProgress {
  step: 'checking' | 'music' | 'video';
  /** 0 to 1, for the video step. */
  done: number;
}

/** The page's own font rules for the families the story is drawn in. */
function fontFaces(): Face[] {
  const faces: Face[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a sheet added by an extension
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const get = (name: string) => rule.style.getPropertyValue(name);
      const family = get('font-family').replace(/^["']|["']$/g, '');
      const url = /url\(["']?([^"')]+)/.exec(get('src'))?.[1];
      if (!url || !['Google Sans Variable', 'Geist Mono'].includes(family)) continue;
      faces.push({
        family,
        url: new URL(url, sheet.href ?? location.href).href,
        weight: get('font-weight') || '400',
        style: get('font-style') || 'normal',
        unicodeRange: get('unicode-range') || 'U+0-10FFFF',
      });
    }
  }
  return faces;
}

const newWorker = () => new Worker(new URL('../../workers/wrapped-export.worker.ts', import.meta.url), { type: 'module' });

/**
 * The story as a video file, or `null` where this browser cannot encode one. Rejects with an `AbortError` when
 * cancelled (the music already being rendered runs out and is thrown away).
 */
export async function exportVideo(
  w: Wrapped,
  avatar: HTMLImageElement | undefined,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal,
): Promise<File | null> {
  if (!('VideoEncoder' in window && 'AudioEncoder' in window && 'OffscreenCanvas' in window)) return null;
  signal.throwIfAborted();
  const worker = newWorker();
  let abort = () => {};
  const aborted = new Promise<never>((_, fail) => {
    abort = () => fail(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  /** Sends one request and waits for its answer, passing progress on. */
  const ask = (request: ExportRequest, transfer: Transferable[] = []) =>
    Promise.race([
      aborted,
      new Promise<Exclude<ExportReply, { type: 'progress' } | { type: 'error' }>>((done, fail) => {
        worker.onerror = () => fail(new Error('The video could not be made.'));
        worker.onmessage = ({ data }: MessageEvent<ExportReply>) => {
          if (data.type === 'progress') onProgress({ step: 'video', done: data.done });
          else if (data.type === 'error') fail(new Error(data.message));
          else done(data);
        };
        worker.postMessage(request, transfer);
      }),
    ]);
  try {
    onProgress({ step: 'checking', done: 0 });
    const probed = await ask({ type: 'probe' });
    const format = probed.type === 'format' ? FORMATS.find((f) => f.id === probed.format) : undefined;
    if (!format) return null;

    onProgress({ step: 'music', done: 0 });
    const music = await Promise.race([aborted, renderScore(w)]);
    const channels = Array.from({ length: music.numberOfChannels }, (_, i) => new Float32Array(music.getChannelData(i)));
    const bitmap = avatar ? await createImageBitmap(avatar).catch(() => undefined) : undefined;
    signal.throwIfAborted();

    onProgress({ step: 'video', done: 0 });
    const result = await ask(
      { type: 'encode', format: format.id, wrapped: w, avatar: bitmap, fonts: fontFaces(), channels, sampleRate: music.sampleRate },
      [...channels.map((c) => c.buffer), ...(bitmap ? [bitmap] : [])],
    );
    if (result.type !== 'done') throw new Error('The video could not be made.');
    return new File([result.buffer], fileName(w, format.extension), { type: format.mime });
  } finally {
    signal.removeEventListener('abort', abort);
    worker.terminate();
  }
}
