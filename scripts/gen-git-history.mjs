// `npm run gen:git-history -- <files> <commits> <dir>`: a synthetic repository with a long history, for the git-stage
// scale check (M12). Starts from the synthetic project (scripts/synthetic.mjs), then makes <commits> commits by five
// authors over two years: most edit 1–12 files, some add a file, delete one or move one, every 50th touches a whole
// module. Ends with `git gc` so history is in packfiles, like a real clone. Deterministic: same arguments, same repo.
// Needs the git CLI; it only writes inside <dir> and never touches the network.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { generateSynthetic } from './synthetic.mjs';

const [nArg = '6000', cArg = '1500', outArg = 'tests/bench/.synthetic/git-history'] = process.argv.slice(2);
const n = Number(nArg);
const commits = Number(cArg);
const dir = resolve(outArg);
if (!(n > 0 && commits > 0)) throw new Error('usage: node scripts/gen-git-history.mjs <files> <commits> [dir]');

let s = 42 + n + commits;
const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const AUTHORS = ['Ada <ada@example.test>', 'Brook <brook@example.test>', 'Cy <cy@example.test>', 'Dee <dee@example.test>', 'Eli <eli@example.test>'];
const VERBS = ['fix', 'feat', 'refactor', 'chore', 'test', 'docs', 'perf'];
const START = Date.UTC(2024, 0, 1) / 1000;
const SPAN = 2 * 365 * 86400;

if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const git = (args, env = {}) => execFileSync('git', args, { cwd: dir, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
git(['init', '-q', '-b', 'main']);
git(['config', 'commit.gpgsign', 'false']);
const files = generateSynthetic(n);
for (const f of files) {
  mkdirSync(join(dir, dirname(f.path)), { recursive: true });
  writeFileSync(join(dir, f.path), f.text);
}
const paths = files.map((f) => f.path).filter((p) => p.endsWith('.js'));
const commit = (i, msg) => {
  const author = AUTHORS[Math.floor(Math.pow(rand(), 1.7) * AUTHORS.length)]; // a few people do most of the work
  const [name, email] = author.replace('>', '').split(' <');
  const date = `${START + Math.floor((i / commits) * SPAN)} +0000`;
  git(['add', '-A']);
  git(['commit', '-q', '-m', msg], { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
};
commit(0, 'chore: initial import');
for (let i = 1; i < commits; i++) {
  const r = rand();
  if (r < 0.04) {
    const p = `src/extra/x${i}.js`;
    mkdirSync(join(dir, 'src/extra'), { recursive: true });
    writeFileSync(join(dir, p), `export const x${i} = ${i};\n`);
    paths.push(p);
    commit(i, `feat: add x${i}`);
  } else if (r < 0.06 && paths.length > 100) {
    const k = Math.floor(rand() * paths.length);
    rmSync(join(dir, paths[k]));
    paths.splice(k, 1);
    commit(i, 'chore: remove dead code');
  } else if (r < 0.08) {
    const k = Math.floor(rand() * paths.length);
    const to = paths[k].replace(/\.js$/, `.moved${i}.js`);
    renameSync(join(dir, paths[k]), join(dir, to));
    paths[k] = to;
    commit(i, 'refactor: rename module file');
  } else {
    const touched = i % 50 === 0 ? paths.filter((p) => p.startsWith(pick(paths).split('/').slice(0, 2).join('/') + '/')) : Array.from({ length: 1 + Math.floor(rand() * 12) }, () => pick(paths));
    for (const p of new Set(touched)) writeFileSync(join(dir, p), readFileSync(join(dir, p), 'utf8') + `// change ${i}\n`);
    commit(i, `${pick(VERBS)}: update ${touched.length} file${touched.length === 1 ? '' : 's'}`);
  }
}
git(['tag', '-a', 'v1.0.0', '-m', 'v1.0.0']);
git(['gc', '-q', '--aggressive']);
console.log(`wrote ${dir}: ${paths.length} source files, ${commits} commits`);
