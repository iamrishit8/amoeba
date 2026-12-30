// The instruments and the mix (D53): plays the notes of a score into any audio context, live or offline, with the
// sounds of its genre (core/wrapped/data/genres.ts). Everything is made from oscillators and noise here; there are no
// samples. Notes are scheduled in order, so a live player can hand them over a little ahead of time.
import { GENRES, type Sound, type Tone, type Wave } from '../../core/wrapped/data/genres';
import { stream } from '../../core/wrapped/identity';
import type { Note, Score } from '../../core/wrapped/score';
import type { Story } from '../../core/wrapped/story';

/** Nothing leaves the mix above this (about -1 dBFS). */
export const CEILING = 0.89;
/** Fade used wherever sound is cut, so that cutting never clicks. */
export const FADE = 0.03;
/** The last part of the story fades to silence: the sound is exactly as long as the pictures. */
const OUTRO_SECONDS = 1.2;

export interface Performance {
  /** Hands over every note that starts before `time` (context time). */
  scheduleUntil(time: number): void;
  /** Fades out and lets go of everything. */
  stop(): void;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Linear up to 0.7, then bending towards the ceiling: peaks can never pass it. */
function ceilingCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  const knee = 0.7;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= knee ? a : knee + (CEILING - knee) * Math.tanh((a - knee) / (CEILING - knee)));
  }
  return curve;
}

/** Seeded noise, so the same story always sounds the same. */
function noiseBuffer(ctx: BaseAudioContext, seconds: number, tag: string, decay = 0): AudioBuffer {
  const channels = decay ? 2 : 1;
  const buffer = ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < channels; c++) {
    const random = stream(c + 1, tag);
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (decay ? (1 - i / data.length) ** decay : 1);
  }
  return buffer;
}

/** A 25% pulse, the thin square of old game consoles. */
function pulseWave(ctx: BaseAudioContext): PeriodicWave {
  const real = new Float32Array(32);
  const imag = new Float32Array(32);
  for (let n = 1; n < 32; n++) {
    real[n] = Math.sin(2 * Math.PI * n * 0.25) / n;
    imag[n] = (1 - Math.cos(2 * Math.PI * n * 0.25)) / n;
  }
  return ctx.createPeriodicWave(real, imag);
}

/**
 * The year played from `from` seconds into the story, starting at context time `at`.
 * Chain: drums | bass, chords, lead (pushed down by the kick) + echo and room → high-pass → compressor → trim →
 * ceiling → fades → `destination`.
 */
export function perform(ctx: BaseAudioContext, score: Score, story: Story, destination: AudioNode, from = 0, at = ctx.currentTime): Performance {
  const sound: Sound = GENRES.find((g) => g.id === score.genre)!.sound;
  const beat = 60 / score.bpm;
  const total = story.seconds;
  /** Context time of a moment of the story. */
  const when = (seconds: number) => at + seconds - from;
  const sources = new Set<AudioScheduledSourceNode>();

  const gain = (value: number, to?: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = value;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, frequency: number, to: AudioNode, q = 0.7) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const pan = (value: number, to: AudioNode): AudioNode => {
    if (!ctx.createStereoPanner) return to;
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    p.connect(to);
    return p;
  };

  // the end of the chain first
  const out = gain(1, destination);
  const shaper = ctx.createWaveShaper();
  shaper.curve = ceilingCurve();
  shaper.connect(out);
  const trim = gain(sound.level, shaper);
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -16;
  squeeze.knee.value = 10;
  squeeze.ratio.value = 3;
  squeeze.attack.value = 0.006;
  squeeze.release.value = 0.18;
  squeeze.connect(trim);
  // a little air on top, so the mix is not all low end
  const air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 4500;
  air.gain.value = 4;
  air.connect(squeeze);
  const master = filter('highpass', 30, air);

  const drums = gain(1, master);
  const ducked = gain(1, master);
  // chords and lead open up over the build and are fully open at the drop
  const sweep = filter('lowpass', 16_000, ducked);
  const dropAt = (score.notes.find((n) => n.voice === 'crash')?.beat ?? 0) * beat;
  if (from < dropAt) {
    const closed = 2000;
    sweep.frequency.setValueAtTime(closed * (16_000 / closed) ** ((from / dropAt) ** 2), at);
    sweep.frequency.exponentialRampToValueAtTime(16_000, when(dropAt));
  }

  const echo = ctx.createDelay(2);
  echo.delayTime.value = Math.min(2, sound.echo.beats * beat);
  const echoDark = filter('lowpass', 2800, gain(sound.echo.feedback, echo));
  echo.connect(echoDark);
  echo.connect(ducked);
  const room = ctx.createConvolver();
  room.buffer = noiseBuffer(ctx, sound.room, 'room', 3);
  const roomLow = filter('highpass', 250, room);
  room.connect(gain(0.6, ducked));

  const noise = noiseBuffer(ctx, 2, 'noise');
  const pulse = pulseWave(ctx);

  // fade in after a seek, and out at the end of the story
  out.gain.setValueAtTime(0, at);
  out.gain.linearRampToValueAtTime(1, at + FADE);
  const fadeFrom = Math.max(from + FADE, total - OUTRO_SECONDS);
  out.gain.setValueAtTime(1, when(fadeFrom));
  out.gain.linearRampToValueAtTime(0, when(Math.max(total, fadeFrom + FADE)));

  const run = (source: AudioScheduledSourceNode, start: number, stop: number) => {
    source.start(start);
    source.stop(stop);
    sources.add(source);
    source.onended = () => sources.delete(source);
  };
  const osc = (wave: Wave, frequency: number, to: AudioNode, start: number, stop: number, detune = 0) => {
    const o = ctx.createOscillator();
    if (wave === 'pulse') o.setPeriodicWave(pulse);
    else o.type = wave;
    o.frequency.value = frequency;
    o.detune.value = detune;
    o.connect(to);
    run(o, start, stop);
    return o;
  };
  const hiss = (to: AudioNode, start: number, stop: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.connect(to);
    run(s, start, stop);
  };
  /** A short sound that only falls: 2 ms up, then down to nothing over `decay`. */
  const strike = (level: number, t: number, decay: number, to: AudioNode) => {
    const g = gain(0, to);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(level * 0.001, t + decay);
    g.gain.linearRampToValueAtTime(0, t + decay + 0.005);
    return g;
  };

  const tuned = (tone: Tone, midi: number, t: number, seconds: number, velocity: number, to: AudioNode, spread: number) => {
    const peak = tone.level * velocity;
    const off = t + Math.max(seconds, tone.attack + 0.01);
    const end = off + tone.release;
    const env = gain(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + tone.attack);
    const settled = Math.min(off, t + tone.attack + tone.decay);
    const share = (settled - t - tone.attack) / tone.decay;
    const held = peak * (1 - (1 - tone.sustain) * share);
    env.gain.linearRampToValueAtTime(held, settled);
    env.gain.setValueAtTime(held, off);
    env.gain.linearRampToValueAtTime(0, end);
    env.connect(pan(spread, to));
    if (tone.echo) env.connect(gain(tone.echo, echo));
    if (tone.room) env.connect(gain(tone.room, roomLow));
    const low = filter('lowpass', tone.cutoff, env);
    if (tone.bite) {
      low.frequency.setValueAtTime(tone.cutoff * (1 + tone.bite), t);
      low.frequency.exponentialRampToValueAtTime(tone.cutoff, t + tone.attack + tone.decay);
    }
    const two = tone.detune ? [-tone.detune, tone.detune] : [0];
    for (const cents of two) osc(tone.wave, hz(midi), low, t, end + 0.01, cents);
    return env;
  };

  let count = 0;
  const play = (note: Note) => {
    const start = note.beat * beat;
    let seconds = note.beats * beat;
    // a held note that began before a seek is picked up where it is; a struck one is not
    const late = from - start;
    if (late > 0.005) {
      if ((note.voice !== 'chord' && note.voice !== 'bass') || late >= seconds) return;
      seconds -= late;
    }
    const swung = (note.beat * 4) % 2 === 1 ? sound.swing * (beat / 4) : 0;
    const t = when(Math.max(start, from) + swung);
    const v = note.velocity;
    count++;
    switch (note.voice) {
      case 'lead':
        tuned(sound.lead, note.midi!, t, seconds * 0.9, v, sweep, count % 2 ? 0.18 : -0.18);
        break;
      case 'chord':
        tuned(sound.chord, note.midi!, t, seconds * 0.92, v, sweep, ((note.midi! % 5) - 2) * 0.22);
        break;
      case 'bass': {
        const env = tuned(sound.bass, note.midi!, t, seconds * 0.92, v, ducked, 0);
        // the sine under it shares the envelope but not the filter
        osc('sine', hz(note.midi!), gain(sound.bass.sub, env), t, t + seconds + sound.bass.release + 0.01);
        break;
      }
      case 'kick': {
        const k = sound.kick;
        const o = osc('sine', k.from, strike(k.level * v, t, k.decay, drums), t, t + k.decay + 0.02);
        o.frequency.setValueAtTime(k.from, t);
        o.frequency.exponentialRampToValueAtTime(k.to, t + k.decay * 0.45);
        if (sound.duck) {
          ducked.gain.setTargetAtTime(1 - sound.duck, t, 0.006);
          ducked.gain.setTargetAtTime(1, t + 0.04, beat * 0.16);
        }
        break;
      }
      case 'snare': {
        const s = sound.snare;
        // a clap is three short bursts before the tail
        const hits = s.clap ? [0, 0.012, 0.024] : [0];
        const band = filter('bandpass', s.noise, drums, 0.8);
        band.connect(gain(0.25, roomLow));
        for (const [i, offset] of hits.entries()) {
          const last = i === hits.length - 1;
          const decay = last ? s.decay : 0.012;
          hiss(strike(s.level * v, t + offset, decay, band), t + offset, t + offset + decay + 0.01);
        }
        if (s.tone) osc('triangle', s.tone, strike(s.level * v * 0.6, t, s.decay * 0.6, drums), t, t + s.decay);
        break;
      }
      case 'hat': {
        const h = sound.hat;
        hiss(strike(h.level * v, t, h.decay, filter('highpass', h.cutoff, pan(count % 2 ? 0.25 : -0.1, drums))), t, t + h.decay + 0.01);
        break;
      }
      case 'crash': {
        const wash = strike(0.22 * v, t, 1.8, filter('highpass', 4000, drums));
        wash.connect(gain(0.3, roomLow));
        hiss(wash, t, t + 1.82);
        // and the floor drops with it
        const boom = osc('sine', 90, strike(0.45 * v, t, 1.1, drums), t, t + 1.12);
        boom.frequency.setValueAtTime(90, t);
        boom.frequency.exponentialRampToValueAtTime(36, t + 0.8);
        break;
      }
      case 'riser': {
        const band = filter('bandpass', 400, ducked, 2);
        band.frequency.setValueAtTime(400, t);
        band.frequency.exponentialRampToValueAtTime(7000, t + seconds);
        const g = gain(0, band);
        g.gain.setValueAtTime(0, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.3 * v, t + seconds - 0.02);
        g.gain.linearRampToValueAtTime(0, t + seconds);
        hiss(g, t, t + seconds + 0.01);
        break;
      }
    }
  };

  let next = 0;
  return {
    scheduleUntil(time) {
      while (next < score.notes.length && when(score.notes[next].beat * beat) < time) play(score.notes[next++]);
    },
    stop() {
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + FADE);
      next = score.notes.length;
      for (const s of sources) s.stop(now + FADE);
      setTimeout(() => out.disconnect(), 200);
    },
  };
}
