// amoeba logo mark: an irregular white blob (the cell body) with a nucleus on the accent square. On hover of
// `.logo-link`, and while `busy` (an analysis is running), the nucleus drifts and the body breathes; both are CSS and
// switch off under reduced motion. `.logo-a` is the nucleus, `.logo-b` the body.
export function LogoMark({ size = 26, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <span aria-hidden="true" data-testid="logo-mark" data-busy={busy || undefined} className={`inline-grid shrink-0 place-items-center rounded-[8px] bg-[var(--accent)] ${busy ? 'logo-busy' : ''}`} style={{ width: size, height: size }}>
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 24 24">
        <path className="logo-b" fill="var(--accent-mark)" d="M8.6 4.6c1.9-1.6 4.4-1.3 5.4.5.6 1.1.4 2.2 1.4 2.9 1.2.9 3.6.4 4.8 2.2 1.2 1.9.2 3.6-.9 4.6-1.1 1-.9 2.3-1.7 3.5-1.3 1.9-4.2 2.3-6 .9-1-.8-2-.6-3.2-.4-2.4.4-4.6-1.1-4.8-3.4-.1-1.6.8-2.4 1-3.6.2-1.5-.9-2.5-.3-3.9.5-1.2 2-1.3 2.9-2.3z" />
        <circle className="logo-a" cx="9.4" cy="12.6" r="2.6" fill="var(--accent)" />
      </svg>
    </span>
  );
}
