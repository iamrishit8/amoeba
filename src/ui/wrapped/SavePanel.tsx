// The end card's save screens, over the story: the video being made and then saved, or both picture cards, each with
// its buttons. Closing the screen cancels a video still being made.
import { Download, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Wrapped } from '../../core/wrapped/build';
import { CARDS, type CardShape } from '../../core/wrapped/draw/card';
import type { ExportProgress } from './export';
import { canShare, cardFile, download, share } from './files';

const NAMES: Record<CardShape, string> = { story: 'Story', square: 'Square' };

/** Share (where the browser can share this file) and download. */
function Actions({ file, what, testId }: { file: File; what: string; testId: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {canShare(file) && (
        <button type="button" className="wrapped-pill" onClick={() => void share(file)} aria-label={`Share the ${what}`} data-testid={`wrapped-share-${testId}`}>
          <Share2 aria-hidden="true" size={16} /> Share
        </button>
      )}
      <button type="button" className="wrapped-pill" onClick={() => download(file)} aria-label={`Download the ${what}`} data-testid={`wrapped-download-${testId}`}>
        <Download aria-hidden="true" size={16} /> Download
      </button>
    </div>
  );
}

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
          <Actions file={file} what={`${shape} image`} testId={shape} />
        </li>
      ))}
    </ul>
  );
}

const STEPS: Record<ExportProgress['step'], string> = {
  checking: 'Checking what this browser can make…',
  music: 'Rendering your music…',
  video: 'Drawing your video…',
};

interface VideoProps {
  wrapped: Wrapped;
  avatar?: HTMLImageElement;
  /** A video already made for this story, so that asking again does not make it again. */
  made: File | null;
  onMade: (file: File) => void;
  onCancel: () => void;
}

function Video({ wrapped, avatar, made, onMade, onCancel }: VideoProps) {
  const [file, setFile] = useState(made);
  const [progress, setProgress] = useState<ExportProgress>({ step: 'checking', done: 0 });
  const [problem, setProblem] = useState<'unsupported' | 'failed' | null>(null);
  const since = useRef(0);

  useEffect(() => {
    if (made) return;
    const stop = new AbortController();
    // the muxer and the worker are fetched only now
    import('./export')
      .then(({ exportVideo }) =>
        exportVideo(
          wrapped,
          avatar,
          (p) => {
            if (stop.signal.aborted) return;
            if (p.step !== 'video' || p.done === 0) since.current = performance.now();
            setProgress(p);
          },
          stop.signal,
        ),
      )
      .then(
        (result) => {
          if (stop.signal.aborted) return;
          if (!result) return setProblem('unsupported');
          setFile(result);
          onMade(result);
        },
        (error) => {
          if (stop.signal.aborted) return;
          console.error(error);
          setProblem('failed');
        },
      );
    return () => stop.abort();
  }, [wrapped, avatar]); // eslint-disable-line react-hooks/exhaustive-deps

  if (problem) {
    return (
      <>
        <p className="mt-4 text-[14px]" role="alert" data-testid="wrapped-video-problem">
          {problem === 'unsupported'
            ? 'This browser cannot make videos (it has no suitable video and sound encoder). You can still save your story as pictures.'
            : 'The video could not be made in this browser. You can still save your story as pictures.'}
        </p>
        <Images wrapped={wrapped} avatar={avatar} />
      </>
    );
  }
  if (!file) {
    const percent = Math.round(progress.done * 100);
    // judged from the frames so far, once there are enough of them to judge by
    const left = progress.done > 0.08 && since.current ? Math.ceil((((performance.now() - since.current) / 1000) * (1 - progress.done)) / progress.done) : null;
    return (
      <div className="mt-4" data-testid="wrapped-video-progress" data-step={progress.step}>
        <p className="text-[14px]" role="status">{STEPS[progress.step]}</p>
        <progress className="mt-3 w-full [accent-color:var(--w-ground-ink)]" max={100} value={progress.step === 'video' ? percent : undefined} aria-label="Video progress" />
        <p className="mono mt-1 text-[13px]" data-testid="wrapped-video-percent">
          {progress.step === 'video' ? `${percent}%${left === null ? '' : `, about ${left} s left`}` : '\u00a0'}
        </p>
        <p className="mt-3 text-[13px]">Made on this device; nothing is uploaded. You can switch tabs while it works.</p>
        <button type="button" className="wrapped-pill mt-4" onClick={onCancel} data-testid="wrapped-video-cancel">
          Cancel
        </button>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-col items-start gap-3" data-testid="wrapped-video-ready">
      <p className="text-[14px]" role="status">
        Your video is ready: <span className="mono [overflow-wrap:anywhere]">{file.name}</span>, {(file.size / 1e6).toFixed(1)} MB.
      </p>
      <Actions file={file} what="video" testId="video" />
    </div>
  );
}

interface Props extends VideoProps {
  kind: 'video' | 'image';
  onClose: () => void;
}

export default function SavePanel({ kind, wrapped, avatar, made, onMade, onClose }: Omit<Props, 'onCancel'>) {
  return (
    <div className="wrapped-list" data-testid="wrapped-save">
      <div className="mx-auto w-full max-w-[560px] px-5 py-6">
        <button type="button" className="wrapped-pill" onClick={onClose} autoFocus data-testid="wrapped-save-close">
          Back to the story
        </button>
        <h2 className="mt-6 text-[24px] font-semibold">{kind === 'video' ? 'Save your video' : 'Save your pictures'}</h2>
        {kind === 'video' ? <Video wrapped={wrapped} avatar={avatar} made={made} onMade={onMade} onCancel={onClose} /> : <Images wrapped={wrapped} avatar={avatar} />}
      </div>
    </div>
  );
}
