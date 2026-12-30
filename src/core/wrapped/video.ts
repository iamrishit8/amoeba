// What the exported video is (D53, D58): its size and rate, the two formats it can be written in, and the choice
// between them. No browser APIs: the export worker asks them and this decides.
import { STAGE } from './data/look';

export const VIDEO = {
  width: STAGE.width,
  height: STAGE.height,
  fps: 30,
  /** Bits a second: at most about 33 MB for the longest story (50 s). */
  videoBitrate: 5_000_000,
  audioBitrate: 160_000,
  keyFrameSeconds: 2,
} as const;

/** In order of preference: MP4 plays nearly everywhere; WebM is for browsers without an AAC or H.264 encoder. */
export const FORMATS = [
  { id: 'mp4', video: 'avc', audio: 'aac', extension: '.mp4', mime: 'video/mp4', name: 'MP4' },
  { id: 'webm', video: 'vp9', audio: 'opus', extension: '.webm', mime: 'video/webm', name: 'WebM' },
] as const;

export type VideoFormat = (typeof FORMATS)[number];
export type FormatId = VideoFormat['id'];

/** The first format whose picture and sound can both be encoded; `null` when neither can. */
export async function pickFormat(can: (format: VideoFormat) => Promise<boolean>): Promise<VideoFormat | null> {
  for (const format of FORMATS) if (await can(format).catch(() => false)) return format;
  return null;
}

export const frameCount = (seconds: number) => Math.round(seconds * VIDEO.fps);
