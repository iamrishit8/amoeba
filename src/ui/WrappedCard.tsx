// The Home card for GitHub Wrapped (M13 6.4): a dark panel in one of the story's own palettes, the same in both themes,
// with three small slides drawn in SVG. The pictures are decoration, not data. Nothing here loads the story's code or
// goes online: it is a plain link to #wrapped.
import { ArrowRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { PALETTES } from '../core/wrapped/data/palettes';

const P = PALETTES.find((p) => p.id === 'ultraviolet')!;

/** The amoeba of the logo, scaled up: the creature every story is built around. */
const BLOB = 'M8.6 4.6c1.9-1.6 4.4-1.3 5.4.5.6 1.1.4 2.2 1.4 2.9 1.2.9 3.6.4 4.8 2.2 1.2 1.9.2 3.6-.9 4.6-1.1 1-.9 2.3-1.7 3.5-1.3 1.9-4.2 2.3-6 .9-1-.8-2-.6-3.2-.4-2.4.4-4.6-1.1-4.8-3.4-.1-1.6.8-2.4 1-3.6.2-1.5-.9-2.5-.3-3.9.5-1.2 2-1.3 2.9-2.3z';

/** 7 rows by 6 columns of made-up activity, 0 to 3. */
const HEAT = [1, 0, 2, 3, 1, 0, 2, 3, 3, 1, 0, 2, 0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 3, 3, 1, 3, 3, 2, 1, 0, 0, 2, 1, 3, 2, 2, 2, 1, 3, 0, 3, 1];

function Slide({ fill, className, children }: { fill: string; className: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 90 160" className={`wrapped-mini ${className}`}>
      <rect width="90" height="160" rx="10" fill={fill} />
      <rect x="8" y="8" width="34" height="3" rx="1.5" fill={P.bg} />
      <rect x="45" y="8" width="37" height="3" rx="1.5" fill={P.bg} opacity="0.3" />
      {children}
    </svg>
  );
}

export function WrappedCard() {
  // the year the page starts on: in January, the one just ended
  const now = new Date();
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const colours = { '--wc-bg': P.bg, '--wc-surface': P.surface, '--wc-ink': P.ink, '--wc-muted': P.muted, '--wc-accent': P.accent, '--wc-accent2': P.accent2 } as CSSProperties;
  return (
    <section className="wrapped-card" style={colours} aria-labelledby="wrapped-card-title" data-testid="wrapped-card">
      <div className="min-w-0 flex-1">
        <div className="wrapped-card-label">New · GitHub Wrapped</div>
        <h2 id="wrapped-card-title" className="mt-2 text-[26px] font-semibold leading-[1.1] tracking-[-0.04em] md:text-[30px]">Your year in code, as a story.</h2>
        <p className="wrapped-card-text mt-2.5 max-w-[420px] text-[13.5px]">
          Type a GitHub username and get an animated recap with its own music and your own amoeba. Save it as a video or a picture.
        </p>
        <a href="#wrapped" className="wrapped-card-link mt-4" data-testid="wrapped-card-link">
          Open Wrapped <ArrowRight aria-hidden="true" size={15} />
        </a>
        <p className="wrapped-card-text mt-3 text-[12px]">
          The one part of amoeba that goes online: it asks GitHub for public activity, only when you press Generate. Your projects stay here.
        </p>
      </div>
      <div className="wrapped-fan" aria-hidden="true">
        <Slide fill={P.accent2} className="wrapped-mini-left">
          {HEAT.map((v, i) => <rect key={i} x={12 + (i % 6) * 11.5} y={40 + Math.floor(i / 6) * 11.5} width="9" height="9" rx="2" fill={P.bg} opacity={0.14 + v * 0.28} />)}
          <rect x="12" y="132" width="44" height="6" rx="3" fill={P.bg} />
        </Slide>
        <Slide fill={P.accent} className="wrapped-mini-mid">
          <g transform="translate(6 30) scale(3.3)"><path d={BLOB} fill={P.bg} /></g>
          <circle cx="37" cy="70" r="10" fill={P.accent} />
          <circle cx="34" cy="69" r="2.2" fill={P.bg} />
          <circle cx="41" cy="69" r="2.2" fill={P.bg} />
          <text x="45" y="138" textAnchor="middle" fontSize="28" fontWeight="700" fill={P.bg}>{year}</text>
        </Slide>
        <Slide fill={P.ink} className="wrapped-mini-right">
          {[70, 56, 40, 30, 18].map((w, i) => <rect key={w} x="10" y={42 + i * 19} width={w} height="13" rx="4" fill={P.bg} opacity={1 - i * 0.16} />)}
          <rect x="10" y="142" width="34" height="6" rx="3" fill={P.bg} />
        </Slide>
      </div>
    </section>
  );
}
