// Writes the story as a video file: every frame drawn by `drawFrame` on an OffscreenCanvas, encoded with WebCodecs
// and muxed with mediabunny, together with the soundtrack the page rendered. Loaded only when a video is asked for;
// cancelling is terminating this worker.
import { AudioSample, AudioSampleSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat } from 'mediabunny';
import { drawFrame } from '../core/wrapped/draw/frame';
import { FORMATS, frameCount, pickFormat, VIDEO } from '../core/wrapped/video';
import type { ExportReply, ExportRequest, Face } from './wrapped-export.protocol';

type Encode = Extract<ExportRequest, { type: 'encode' }>;

const post = (reply: ExportReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(reply, transfer);
const videoQuality = () => new Quality({ bitrate: VIDEO.videoBitrate, bitrateMode: 'variable' });
const audioQuality = () => new Quality({ bitrate: VIDEO.audioBitrate });

const probe = () =>
  pickFormat(
    async (f) =>
      (await canEncodeVideo(f.video, { width: VIDEO.width, height: VIDEO.height, quality: videoQuality() })) &&
      (await canEncodeAudio(f.audio, { numberOfChannels: 2, sampleRate: 48_000, quality: audioQuality() })),
  );

async function loadFonts(faces: Face[]): Promise<void> {
  const fonts = (self as unknown as { fonts: FontFaceSet }).fonts;
  await Promise.all(
    faces.map((f) => {
      const face = new FontFace(f.family, `url("${f.url}")`, { weight: f.weight, style: f.style, unicodeRange: f.unicodeRange });
      fonts.add(face);
      // a face that does not load leaves its letters to the system's fonts
      return face.load().catch(() => {});
    }),
  );
}

async function encode({ format: id, wrapped, avatar, fonts, channels, sampleRate }: Encode): Promise<ArrayBuffer> {
  await loadFonts(fonts);
  const format = FORMATS.find((f) => f.id === id)!;
  const canvas = new OffscreenCanvas(VIDEO.width, VIDEO.height);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const target = new BufferTarget();
  const output = new Output({ format: id === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
  const video = new CanvasSource(canvas, { codec: format.video, quality: videoQuality(), keyFrameInterval: VIDEO.keyFrameSeconds });
  const audio = new AudioSampleSource({ codec: format.audio, quality: audioQuality() });
  output.addVideoTrack(video, { frameRate: VIDEO.fps });
  output.addAudioTrack(audio);
  await output.start();

  const length = channels[0].length;
  const step = sampleRate / 2;
  let heard = 0;
  /** Adds sound up to half a second past `time`, so that the two tracks stay together in the file. */
  const sound = async (time: number) => {
    while (heard < length && heard / sampleRate < time + 0.5) {
      const frames = Math.min(step, length - heard);
      const data = new Float32Array(frames * channels.length);
      channels.forEach((channel, i) => data.set(channel.subarray(heard, heard + frames), i * frames));
      const sample = new AudioSample({ data, format: 'f32-planar', numberOfChannels: channels.length, sampleRate, timestamp: heard / sampleRate });
      await audio.add(sample);
      sample.close();
      heard += frames;
    }
  };

  const frames = frameCount(wrapped.story.seconds);
  for (let n = 0; n < frames; n++) {
    const time = n / VIDEO.fps;
    drawFrame(ctx, wrapped, time, { avatar });
    await sound(time);
    await video.add(time, 1 / VIDEO.fps);
    if (n % 10 === 9) post({ type: 'progress', done: (n + 1) / frames });
  }
  await sound(wrapped.story.seconds);
  await output.finalize();
  return target.buffer!;
}

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  try {
    if (data.type === 'probe') return post({ type: 'format', format: (await probe())?.id ?? null });
    const buffer = await encode(data);
    post({ type: 'done', buffer }, [buffer]);
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
