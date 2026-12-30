# Deploying amoeba

amoeba is a static site: one `index.html`, hashed JS/CSS chunks, WASM grammars, TypeScript library typings and a
generated service worker. There is no server-side code, no API of its own and no database to run. Anything that serves files
over HTTPS works.

## Build

```bash
npm ci
npm run build        # typecheck, then a static build in dist/
npx vite preview     # optional: serve dist/ locally at http://localhost:4173
```

`dist/` is self-contained. Paths are relative (`base: './'`), so the same build works at a domain root
(`https://amoeba.example.com/`) and under a sub-path (`https://example.github.io/amoeba/`).

## Requirements for the host

| Need | Why |
|---|---|
| **HTTPS** (or `localhost`) | Service workers, `crypto.subtle` and the File System Access API only exist in secure contexts. Over plain HTTP the app still analyses, but offline use and folder re-reading are off. |
| `.wasm` served as `application/wasm` | The tree-sitter grammars. Most hosts already do; if not, parsing still works but compiles more slowly. |
| No long cache on `index.html` and `sw.js` | They are not content-hashed. Use `Cache-Control: no-cache` for both so new deploys are picked up. Everything under `assets/` is content-hashed and can be `public, max-age=31536000, immutable`. |
| No special isolation headers | amoeba does not use `SharedArrayBuffer`, so COOP/COEP are not needed. |

After a new deploy, an open tab keeps the version it loaded. The new service worker takes over on the next load and
deletes the old cache (`amoeba-<version>`).

## Recommended security headers

There are two policies. Both are read by `tests/e2e/m12-deploy.spec.ts`, which runs the whole app under each (sample
project, map, flows, data, export with Mermaid, search) and asserts no violation, so keep the blocks and the tests in step.

**Default** (GitHub Wrapped works). The browser allows requests to your own origin and the two GitHub hosts Wrapped
uses, and nothing else:

```csp
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
worker-src 'self';
connect-src 'self' https://api.github.com https://avatars.githubusercontent.com;
img-src 'self' data: blob: https://avatars.githubusercontent.com;
style-src 'self' 'unsafe-inline';
font-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none';
frame-ancestors 'none'
```

**Wrapped off** (strict). No request to any other origin can leave the browser: amoeba's privacy promise for your code
becomes something the platform enforces for the whole site. The GitHub Wrapped page still opens, plays the built-in example
and reopens saved stories, but Generate says the site's policy does not allow contacting GitHub.

```csp-wrapped-off
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
worker-src 'self';
connect-src 'self';
img-src 'self' data: blob:;
style-src 'self' 'unsafe-inline';
font-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none';
frame-ancestors 'none'
```

Why each exception is there:
- `'wasm-unsafe-eval'`: compiling the tree-sitter WASM grammars. Plain `'unsafe-eval'` is not needed.
- `style-src 'unsafe-inline'`: React `style` attributes (layout sizes, chart positions) and Mermaid's generated SVG styles.
- `img-src data: blob:`: the favicon and the PNG/SVG exports of graphs.
- `connect-src https://api.github.com` (default only): the profile, repositories and counts (with the optional token, GraphQL too) a Wrapped story is made
  from. `https://avatars.githubusercontent.com` in `connect-src` and `img-src`: the profile picture.

Also recommended: `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`,
`Permissions-Policy: camera=(), microphone=(), geolocation=()`.

## Host recipes

The recipes use the default policy. To switch Wrapped off, put the strict one in its place.

**Netlify**: publish directory `dist`, build command `npm run build`, and a `dist/_headers` file (or `netlify.toml`):

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://api.github.com https://avatars.githubusercontent.com; img-src 'self' data: blob: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
/index.html
  Cache-Control: no-cache
/sw.js
  Cache-Control: no-cache
/assets/*
  Cache-Control: public, max-age=31536000, immutable
```

**Vercel**: framework preset "Vite" (output `dist`), and the same headers in `vercel.json` under `"headers"`.

**GitHub Pages**: build in an Action and upload `dist/` with `actions/upload-pages-artifact`. Pages cannot set
response headers; add the policy as `<meta http-equiv="Content-Security-Policy" content="…">` in `index.html` if you
need it (`frame-ancestors` is ignored in a meta tag).

**nginx**:

```nginx
location / {
  try_files $uri $uri/ /index.html;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://api.github.com https://avatars.githubusercontent.com; img-src 'self' data: blob: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'" always;
  add_header Referrer-Policy no-referrer always;
  add_header X-Content-Type-Options nosniff always;
}
location = /sw.js      { add_header Cache-Control no-cache; }
location = /index.html { add_header Cache-Control no-cache; }
location /assets/      { add_header Cache-Control "public, max-age=31536000, immutable"; }
types { application/wasm wasm; }
```

**Any other static host** (S3 + CloudFront, Cloudflare Pages, Caddy …): serve `dist/`, apply the same headers.

## Checking a deploy

1. Open the site, open the browser's network panel, press "Try a sample project". Every request goes to your own
   origin; after the first load, reloading offline still works.
2. The header pill says "100% local · nothing leaves this browser".
   Opening GitHub Wrapped changes it to say that Wrapped asks GitHub; only pressing Generate there sends a request.
3. The console shows no Content-Security-Policy errors.

## Browser support

Tested end to end (`BROWSERS=all npm run test:e2e`) on Chromium, Firefox and WebKit (Safari's engine); see
QUALITY.md § Browsers. Re-opening a stored project's folder without picking it again needs the File System Access API
(Chromium-based browsers); elsewhere amoeba uses its stored copy of the sources.
