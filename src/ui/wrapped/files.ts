// Turning the story into files on this device: the image cards, and saving a file. Nothing is uploaded.
import type { Wrapped } from '../../core/wrapped/build';
import { CARDS, drawCard, fileName, type CardShape } from '../../core/wrapped/draw/card';

/** A card as a PNG. The fonts must already be loaded (the player loads them before drawing). */
export function cardFile(w: Wrapped, shape: CardShape, avatar?: CanvasImageSource): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = CARDS[shape].width;
  canvas.height = CARDS[shape].height;
  drawCard(canvas.getContext('2d')!, w, shape, avatar);
  return new Promise((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(new File([blob], fileName(w, `-${shape}.png`), { type: 'image/png' })) : fail(new Error('This browser could not make the picture.'))), 'image/png'),
  );
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  // the browser reads the address after the click returns
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Whether the system's share sheet takes this file. */
export const canShare = (file: File): boolean => !!navigator.canShare?.({ files: [file] });

/** Opens the share sheet. Dismissing it is not a failure; if it cannot be opened, the file is saved instead. */
export async function share(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    if ((e as Error).name !== 'AbortError') download(file);
  }
}
