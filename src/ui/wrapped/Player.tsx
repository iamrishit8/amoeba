// The story player: full window, a 9:16 stage, one progress segment per slide. The canvas is drawn by `drawFrame`
// from the time on a clock (core/wrapped/clock.ts); this file only decides what that time is and handles input. The
// words on the canvas are mirrored for screen readers and listed on request (D52).
// Sound never holds the pictures back: they run on the page's time until the browser lets audio through, then the
// audio clock takes over and leads them. With reduced motion the pictures' clock never runs (each slide is shown
// finished and advanced by hand); sound is off until asked for and then plays on its own.
import { ChevronLeft, ChevronRight, Film, Image as ImageIcon, List, Maximize, Pause, Play, RotateCcw, Share2, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Wrapped } from '../../core/wrapped/build';
import { createClock, type Clock } from '../../core/wrapped/clock';
import { slideText } from '../../core/wrapped/content';
import { STAGE, TONES } from '../../core/wrapped/data/look';
import { drawFrame, settledTime, slideIndexAt } from '../../core/wrapped/draw/frame';
import { toneOf } from '../../core/wrapped/draw/scene';
import { loadAvatar } from '../../net/github';
import { reducedMotion } from '../motion';
import { canShare, cardFile, share } from './files';
import SavePanel from './SavePanel';
import { createSound, type LiveSound } from './sound';

/** A press held at least this long pauses; a shorter one is a tap. */
const HOLD_MS = 250;
const MUTE_KEY = 'amoeba.wrapped.muted';
const VOLUME_KEY = 'amoeba.wrapped.volume';

const storedVolume = () => {
  const v = Number(localStorage.getItem(VOLUME_KEY) ?? 0.8);
  return v >= 0 && v <= 1 ? v : 0.8;
};

/** The fonts the canvas asks for: drawing before they arrive would bake the fallback into the first frames. */
function loadFonts(sample: string): Promise<unknown> {
  const faces = ['400 40px "Google Sans Variable"', '700 40px "Google Sans Variable"', '400 40px "Geist Mono"', '500 40px "Geist Mono"'];
  return Promise.all(faces.map((f) => document.fonts.load(f, sample))).catch(() => {});
}

interface Props {
  wrapped: Wrapped;
  /** The profile picture's address, already checked against the allowlist; `null` for a reopened story. */
  picture: string | null;
  onClose: () => void;
}

export default function Player({ wrapped: w, picture, onClose }: Props) {
  const slides = w.story.slides;
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const silent = useRef<Clock>(null as unknown as Clock);
  silent.current ??= createClock(w.story.seconds);
  // the clock the pictures follow: the silent one, or the sound's
  const clock = useRef<Clock>(null as unknown as Clock);
  clock.current ??= silent.current;
  const sound = useRef<LiveSound | null>(null);
  const avatar = useRef<HTMLImageElement | null>(null);
  const press = useRef<{ at: number; wasPlaying: boolean; timer: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [still] = useState(reducedMotion);
  const [list, setList] = useState(false);
  const [saving, setSaving] = useState<'video' | 'image' | null>(null);
  const video = useRef<File | null>(null);
  // made as the story ends, so that sharing can follow the click at once (browsers require it)
  const [shareable, setShareable] = useState<File | null>(null);
  const [playing, setPlaying] = useState(!still);
  const [ended, setEnded] = useState(false);
  // with reduced motion sound is off until asked for, whatever was chosen before
  const [muted, setMuted] = useState(() => still || localStorage.getItem(MUTE_KEY) === '1');
  const mutedNow = useRef(muted);
  const [volume, setVolume] = useState(storedVolume);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    d.focus();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = before;
      d.close();
    };
  }, []);

  useEffect(() => {
    let live = true;
    video.current = null;
    void Promise.all([loadFonts(`${w.metrics.name ?? ''}${w.metrics.login}Aé`), loadAvatar(picture)]).then(([, img]) => {
      if (!live) return;
      avatar.current = img;
      setReady(true);
    });
    return () => void (live = false);
  }, [w, picture]);

  const sync = () => setPlaying(clock.current.playing());

  /** Hands the pictures to another clock, at the same moment and in the same state. */
  const follow = (next: Clock) => {
    const old = clock.current;
    if (next === old) return;
    const at = old.time();
    const going = old.playing();
    old.pause();
    next.seek(at);
    if (going) next.play();
    clock.current = next;
  };
  const soundChanged = () => {
    const s = sound.current;
    if (!s) return;
    setRunning(s.running());
    if (!still) follow(s.running() ? s.clock : silent.current);
  };
  /** Makes the audio context and asks to be heard. Harmless to repeat. */
  const startSound = () => {
    sound.current ??= createSound(w, volume, () => soundChanged());
    sound.current?.resume();
    return sound.current;
  };
  const setSound = (on: boolean) => {
    mutedNow.current = !on;
    setMuted(!on);
    if (!still) localStorage.setItem(MUTE_KEY, on ? '0' : '1');
    if (on) {
      const s = startSound();
      s?.setVolume(volume);
      if (still) {
        s?.clock.seek(0);
        s?.clock.play();
      }
    } else if (still) sound.current?.clock.pause();
    else sound.current?.setVolume(0);
  };
  /** The sound button: unblocks when the browser is holding sound back, else turns it off or on. */
  const soundButton = () => (!muted && !running ? void startSound() : setSound(muted));
  const changeVolume = (v: number) => {
    setVolume(v);
    localStorage.setItem(VOLUME_KEY, String(v));
    sound.current?.setVolume(v);
  };

  useEffect(
    () => () => {
      sound.current?.dispose();
      sound.current = null;
      clock.current = silent.current;
    },
    [w],
  );
  const play = () => {
    if (still) return;
    clock.current.play();
    sync();
  };
  const pause = () => {
    clock.current.pause();
    sync();
  };
  const toggle = () => (clock.current.playing() ? pause() : play());

  const goTo = (i: number) => {
    if (i >= slides.length) {
      clock.current.pause();
      clock.current.seek(w.story.seconds);
      sync();
      return;
    }
    const wasEnded = clock.current.time() >= w.story.seconds;
    clock.current.seek(slides[Math.max(0, i)].start);
    if (wasEnded && !still) clock.current.play();
    sync();
  };
  const step = (by: number) => goTo(slideIndexAt(w, clock.current.time()) + by);
  const replay = () => {
    clock.current.seek(0);
    play();
    dialog.current?.focus();
  };

  // the drawing loop
  useEffect(() => {
    if (!ready) return;
    const ctx = canvas.current!.getContext('2d')!;
    const stats = { frames: 0, total: 0, worst: 0 };
    let drawn = '';
    let frame = 0;
    // the first painting of anything is slow (glyphs, shaders): paint every slide once before the clock starts
    const paintAll = () => {
      const c = canvas.current!;
      const box = stage.current!.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(box.width * dpr);
      c.height = Math.round(box.height * dpr);
      ctx.setTransform(c.width / STAGE.width, 0, 0, c.height / STAGE.height, 0, 0);
      for (let i = slides.length - 1; i >= 0; i--) drawFrame(ctx, w, settledTime(w, i), { avatar: avatar.current ?? undefined, still });
    };
    const start = () => {
      frame = requestAnimationFrame(() => {
        if (!still && !mutedNow.current) startSound();
        if (!still) clock.current.play();
        setPlaying(clock.current.playing());
        tick();
      });
    };
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = clock.current.time();
      // with reduced motion the music runs by itself and switches itself off at its end
      if (still && sound.current?.clock.playing() && sound.current.clock.time() >= w.story.seconds) {
        sound.current.clock.pause();
        mutedNow.current = true;
        setMuted(true);
      }
      if (t >= w.story.seconds && clock.current.playing()) {
        clock.current.pause();
        setPlaying(false);
      }
      const i = slideIndexAt(w, t);
      setIndex(i);
      setEnded(t >= w.story.seconds);
      bars.current.forEach((bar, n) => {
        if (!bar) return;
        const part = still ? 1 : Math.min(1, (t - slides[i].start) / slides[i].duration);
        bar.style.transform = `scaleX(${n < i ? 1 : n > i ? 0 : part})`;
      });
      const box = stage.current!.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.round(box.width * dpr);
      const height = Math.round(box.height * dpr);
      const key = `${still ? i : t} ${width} ${height}`;
      if (key === drawn || !width) return;
      drawn = key;
      const c = canvas.current!;
      if (c.width !== width || c.height !== height) {
        c.width = width;
        c.height = height;
      }
      const began = performance.now();
      ctx.setTransform(width / STAGE.width, 0, 0, height / STAGE.height, 0, 0);
      drawFrame(ctx, w, t, { avatar: avatar.current ?? undefined, still });
      const took = performance.now() - began;
      stats.frames++;
      stats.total += took;
      stats.worst = Math.max(stats.worst, took);
      c.dataset.frames = String(stats.frames);
      c.dataset.mean = (stats.total / stats.frames).toFixed(2);
      c.dataset.worst = stats.worst.toFixed(2);
    };
    paintAll();
    start();
    // a hidden tab draws nothing, so its clock must not run on either
    const hidden = () => {
      if (!document.hidden) return;
      pause();
      if (still && sound.current?.clock.playing()) setSound(false);
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [ready, w, still]); // eslint-disable-line react-hooks/exhaustive-deps

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void dialog.current?.requestFullscreen?.().catch(() => {});
  };
  const openList = () => {
    pause();
    setList(true);
  };
  const closeList = () => {
    setList(false);
    dialog.current?.focus();
  };

  /** Opens a save screen with the story and its music stopped. */
  useEffect(() => {
    if (!ended) return;
    let live = true;
    void cardFile(w, 'story', avatar.current ?? undefined).then(
      (file) => live && setShareable(canShare(file) ? file : null),
      () => {},
    );
    return () => void (live = false);
  }, [ended, w]);

  const openSave = (kind: 'video' | 'image') => {
    pause();
    sound.current?.clock.pause();
    if (still && !muted) setSound(false);
    setSaving(kind);
  };
  const closeSave = () => {
    setSaving(null);
    dialog.current?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    // the volume slider uses the arrows itself
    if (list || saving || e.target instanceof HTMLInputElement) return;
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(ended ? 0 : -1);
    else if (e.key === ' ' && !onButton) toggle();
    else if (e.key === 'm' || e.key === 'M') setSound(muted);
    else if (e.key === 'f' || e.key === 'F') fullscreen();
    else return;
    e.preventDefault();
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const wasPlaying = clock.current.playing();
    press.current = { at: performance.now(), wasPlaying, timer: window.setTimeout(pause, HOLD_MS) };
  };
  const up = (e: PointerEvent, cancelled = false) => {
    const p = press.current;
    if (!p) return;
    press.current = null;
    clearTimeout(p.timer);
    if (performance.now() - p.at >= HOLD_MS) {
      if (p.wasPlaying) play();
    } else if (!cancelled) {
      const box = stage.current!.getBoundingClientRect();
      step(e.clientX - box.left < box.width / 3 ? (ended ? 0 : -1) : 1);
    }
  };

  const tone = toneOf(w.identity.palette, TONES[slides[index].id]);
  const colours = {
    '--w-ground': w.identity.palette.bg,
    '--w-bg': tone.bg,
    '--w-ink': tone.ink,
    '--w-ground-ink': w.identity.palette.ink,
  } as CSSProperties;

  return (
    <dialog
      ref={dialog}
      className="wrapped-player"
      style={colours}
      tabIndex={-1}
      aria-label={`GitHub Wrapped ${w.metrics.year} for ${w.metrics.login}`}
      onCancel={(e) => {
        e.preventDefault();
        if (saving) closeSave();
        else if (list) closeList();
        else onClose();
      }}
      onKeyDown={onKey}
      data-testid="wrapped-player"
      data-slide={slides[index].id}
      data-index={index}
      data-playing={playing}
      data-ended={ended}
      data-muted={muted}
      data-sound={muted ? 'off' : running ? 'on' : 'blocked'}
      data-still={still}
    >
      <div className="sr-only" aria-live="polite" data-testid="wrapped-mirror">
        {slideText(w, slides[index].id).map((line, i) => <p key={i}>{line}</p>)}
      </div>
      <button type="button" className="wrapped-arrow" style={{ left: 12 }} onClick={() => step(ended ? 0 : -1)} aria-label="Previous slide" data-testid="wrapped-prev">
        <ChevronLeft aria-hidden="true" size={22} />
      </button>
      <div ref={stage} className="wrapped-stage">
        <canvas
          ref={canvas}
          className="h-full w-full touch-none select-none"
          aria-hidden="true"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={(e) => up(e, true)}
          onContextMenu={(e) => e.preventDefault()}
          data-testid="wrapped-canvas"
        />
        {!ready && <p className="absolute inset-0 grid place-items-center text-[14px]" role="status">Getting your story ready…</p>}
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-2.5">
          <div className="flex gap-1" aria-hidden="true" data-testid="wrapped-bars">
            {slides.map((s, i) => (
              <span key={s.id} className="wrapped-segment">
                <span ref={(el) => void (bars.current[i] = el)} />
              </span>
            ))}
          </div>
          <div className="pointer-events-auto mt-1 flex items-center justify-end gap-0.5">
            {!still && (
              <button type="button" className="wrapped-control" onClick={toggle} disabled={ended} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (space)' : 'Play (space)'} data-testid="wrapped-play-pause">
                {playing ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
              </button>
            )}
            <button
              type="button"
              className={!muted && !running ? 'wrapped-control wrapped-tap' : 'wrapped-control'}
              onClick={soundButton}
              aria-label={muted ? 'Turn sound on' : running ? 'Mute' : 'Tap for sound'}
              title={muted ? 'Turn sound on (M)' : running ? 'Mute (M)' : 'Tap for sound'}
              data-testid="wrapped-sound"
            >
              {muted || !running ? <VolumeX aria-hidden="true" size={16} /> : <Volume2 aria-hidden="true" size={16} />}
              {!muted && !running && <span>Tap for sound</span>}
            </button>
            {!muted && running && (
              <input
                type="range"
                className="wrapped-volume"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => changeVolume(Number(e.target.value))}
                aria-label="Volume"
                data-testid="wrapped-volume"
              />
            )}
            <button type="button" className="wrapped-control" onClick={openList} aria-label="View as a list" title="View as a list" data-testid="wrapped-list-toggle">
              <List aria-hidden="true" size={16} />
            </button>
            {document.fullscreenEnabled && (
              <button type="button" className="wrapped-control" onClick={fullscreen} aria-label="Full screen" title="Full screen (F)" data-testid="wrapped-fullscreen">
                <Maximize aria-hidden="true" size={16} />
              </button>
            )}
            <button type="button" className="wrapped-control" onClick={onClose} aria-label="Close" title="Close (Esc)" data-testid="wrapped-close">
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        </div>
        {ended && (
          <div className="wrapped-end" data-testid="wrapped-end">
            <button type="button" className="wrapped-pill" onClick={() => openSave('video')} data-testid="wrapped-save-video">
              <Film aria-hidden="true" size={16} /> Save video
            </button>
            <button type="button" className="wrapped-pill" onClick={() => openSave('image')} data-testid="wrapped-save-image">
              <ImageIcon aria-hidden="true" size={16} /> Save image
            </button>
            {shareable && (
              // the video once there is one, else the story picture
              <button type="button" className="wrapped-pill" onClick={() => void share(video.current && canShare(video.current) ? video.current : shareable)} data-testid="wrapped-share">
                <Share2 aria-hidden="true" size={16} /> Share
              </button>
            )}
            <button type="button" className="wrapped-pill wrapped-pill-quiet" onClick={replay} data-testid="wrapped-replay">
              <RotateCcw aria-hidden="true" size={16} /> Replay
            </button>
            <button type="button" className="wrapped-pill wrapped-pill-quiet" onClick={onClose} data-testid="wrapped-done">
              Done
            </button>
          </div>
        )}
      </div>
      <button type="button" className="wrapped-arrow" style={{ right: 12 }} onClick={() => step(1)} aria-label="Next slide" data-testid="wrapped-next">
        <ChevronRight aria-hidden="true" size={22} />
      </button>
      {saving && (
        <SavePanel kind={saving} wrapped={w} avatar={avatar.current ?? undefined} made={video.current} onMade={(file) => (video.current = file)} onClose={closeSave} />
      )}
      {list && (
        <div className="wrapped-list" data-testid="wrapped-list">
          <div className="mx-auto w-full max-w-[560px] px-5 py-6">
            <button type="button" className="wrapped-pill" onClick={closeList} autoFocus data-testid="wrapped-list-close">
              Back to the story
            </button>
            <h2 className="mt-6 text-[24px] font-semibold">{w.metrics.name ?? w.metrics.login}, {w.metrics.year}</h2>
            <ol className="mt-4 space-y-5">
              {slides.map((s) => {
                const [title, ...rest] = slideText(w, s.id);
                return (
                  <li key={s.id} data-testid="wrapped-list-item">
                    <h3 className="text-[16px] font-semibold">{title}</h3>
                    {rest.map((line, i) => <p key={i} className="text-[14px] [overflow-wrap:anywhere]">{line}</p>)}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </dialog>
  );
}
