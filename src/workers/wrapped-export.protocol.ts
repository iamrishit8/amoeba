// Messages between the page and the video export worker.
import type { Wrapped } from '../core/wrapped/build';
import type { FormatId } from '../core/wrapped/video';

/** One `@font-face` of the page, for the worker to load again (workers do not see the page's fonts). */
export interface Face {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange: string;
}

export type ExportRequest =
  | { type: 'probe' }
  | {
      type: 'encode';
      format: FormatId;
      wrapped: Wrapped;
      avatar?: ImageBitmap;
      fonts: Face[];
      /** The soundtrack, one array a channel; their buffers are transferred. */
      channels: Float32Array<ArrayBuffer>[];
      sampleRate: number;
    };

export type ExportReply =
  | { type: 'format'; format: FormatId | null }
  | { type: 'progress'; done: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string };
