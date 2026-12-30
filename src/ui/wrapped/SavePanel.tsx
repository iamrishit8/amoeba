// The end card's "Save image" screen, over the story: both cards as they will be saved, each with its buttons.
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Wrapped } from '../../core/wrapped/build';
import { CARDS, type CardShape } from '../../core/wrapped/draw/card';
import { cardFile, download } from './files';

const NAMES: Record<CardShape, string> = { story: 'Story', square: 'Square' };

interface Card {
  shape: CardShape;
  file: File;
  url: string;
}

function Images({ wrapped, avatar }: { wrapped: Wrapped; avatar?: CanvasImageSource }) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let made: Card[] = [];
    Promise.all(
      (Object.keys(CARDS) as CardShape[]).map(async (shape) => {
        const file = await cardFile(wrapped, shape, avatar);
        return { shape, file, url: URL.createObjectURL(file) };
      }),
    ).then(
      (result) => {
        made = result;
        if (live) setCards(result);
        else made.forEach((c) => URL.revokeObjectURL(c.url));
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      made.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, [wrapped, avatar]);

  if (failed) return <p className="mt-4 text-[14px]" role="alert">This browser could not make the pictures.</p>;
  if (!cards) return <p className="mt-4 text-[14px]" role="status">Making your pictures…</p>;
  return (
    <ul className="mt-4 grid grid-cols-2 items-start gap-4">
      {cards.map(({ shape, file, url }) => (
        <li key={shape} className="flex flex-col items-center gap-2" data-testid={`wrapped-card-${shape}`}>
          <img src={url} width={CARDS[shape].width} height={CARDS[shape].height} alt={`${NAMES[shape]} card`} className="h-auto w-full rounded-[10px]" />
          <p className="text-[13px]">{NAMES[shape]}, {CARDS[shape].width} × {CARDS[shape].height}</p>
          <button type="button" className="wrapped-pill" onClick={() => download(file)} aria-label={`Download the ${shape} image`} data-testid={`wrapped-download-${shape}`}>
            <Download aria-hidden="true" size={16} /> Download
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  wrapped: Wrapped;
  avatar?: CanvasImageSource;
  onClose: () => void;
}

export default function SavePanel({ wrapped, avatar, onClose }: Props) {
  return (
    <div className="wrapped-list" data-testid="wrapped-save">
      <div className="mx-auto w-full max-w-[560px] px-5 py-6">
        <button type="button" className="wrapped-pill" onClick={onClose} autoFocus data-testid="wrapped-save-close">
          Back to the story
        </button>
        <h2 className="mt-6 text-[24px] font-semibold">Save your story</h2>
        <Images wrapped={wrapped} avatar={avatar} />
      </div>
    </div>
  );
}
