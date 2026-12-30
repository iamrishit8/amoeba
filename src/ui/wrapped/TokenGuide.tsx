// How to make a token for Wrapped that can only read. Words only: no link, so nothing here names another site.
export default function TokenGuide() {
  return (
    <details className="mt-2 text-[12.5px]" data-testid="wrapped-token-guide">
      <summary className="cursor-pointer" data-testid="wrapped-token-guide-toggle">How to make a read-only token</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>On GitHub: your picture → Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token.</li>
        <li>Name it “wrapped” and give it the shortest expiration offered that suits you, a few days is plenty.</li>
        <li>Resource owner: yourself. A token reaches one owner: an organisation’s private repositories need a token of their own, if the organisation allows it.</li>
        <li>Repository access: <b>Public repositories</b> to add only the calendar and reviews, or <b>All repositories</b> (or a chosen few) to include private work.</li>
        <li>For private work, under Repository permissions set <b>Contents</b>, <b>Issues</b> and <b>Pull requests</b> to <b>Read-only</b>. Add nothing with write access.</li>
        <li>Generate, copy it, paste it above. When you are done, delete it on the same GitHub page.</li>
      </ol>
      <p className="muted mt-2">
        A classic token with the <span className="mono">repo</span> box ticked can also change your repositories, so it is not recommended. If GitHub refuses the token or shows less
        than you expect, the page says what it could not read.
      </p>
    </details>
  );
}
