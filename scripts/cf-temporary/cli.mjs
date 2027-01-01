#!/usr/bin/env node
// Offline by default. Only a reviewed in-memory snapshot reaches Wrangler.
import {createHash} from 'node:crypto';
import {lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const LIMIT = 5 * 1024 * 1024;
const allowed = new Set('html css js mjs svg jpg jpeg png webp avif gif ico woff woff2 mp4 webm m4a mp3 ogg wav wasm glb'.split(' '));
const blocked = /(?:^|[-_.])(credentials?|secrets?|password|auth|tokens?|private|wrangler|config|source|original|raw|backup|cookies?|session|keys?|node_modules)(?:$|[-_.])/i;
const sensitive = /-----BEGIN [^-]*PRIVATE KEY-----|claim[_-]?token["\x27]?\s*[:=]|(?:Bearer\s+|github_pat_|gh[pousr]_)[\w.-]{16,}|(?:(?:cloudflare[_-]?)?api[_-]?token|access[_-]?token|secret[_-]?key|api[_-]?key|password)\s*["']?\s*[:=]\s*["']?[^\s"']{8,}/i;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function snapshot(site) {
  const files = [];
  async function scan(folder, prefix = '') {
    const stat = await lstat(folder);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Expected a real site directory');
    for (const item of (await readdir(folder)).sort()) {
      if (!/^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*$/u.test(item) || blocked.test(item)) {
        throw Error('Hidden, unsafe or reserved name. Use an isolated public site directory.');
      }
      const relative = prefix + item;
      const path = join(folder, item);
      const s = await lstat(path);
      if (s.isDirectory()) {
        await scan(path, relative + '/');
        continue;
      }
      if (!s.isFile() || s.nlink !== 1 || s.isSymbolicLink()) throw Error('Links and special files are forbidden');
      const ext = extname(item).slice(1).toLowerCase();
      if (!allowed.has(ext)) throw Error('Unapproved file type. Export public web assets only.');
      if (files.length >= 1000 || s.size > LIMIT) throw Error('Site exceeds 1,000 files or 5 MiB per file');
      const bytes = await readFile(path);
      if (bytes.length !== s.size || sensitive.test(bytes.toString('latin1'))) {
        throw Error('Changed file or possible secret. Review staging files locally.');
      }
      files.push({relative, bytes, sha256: hash(bytes)});
    }
  }
  await scan(resolve(site));
  if (!files.some(f => f.relative === 'index.html' && f.bytes.length)) throw Error('Missing nonempty index.html');
  return files;
}

export function manifest(files) {
  const entries = files.map(f => ({path:f.relative, size:f.bytes.length, sha256:f.sha256}));
  return {digest:hash(JSON.stringify(entries)),files:entries};
}

export function parse(args) {
  let name = 'static-preview', publish = false, terms = false, site, expected;
  for (let i=0; i<args.length; i++) {
    if (args[i] === '--publish') publish = true;
    else if (args[i] === '--accept-terms') terms = true;
    else if (args[i] === '--expect') expected = args[++i];
    else if (args[i] === '--name') name = args[++i];
    else if (!args[i].startsWith('-') && !site) site = args[i];
    else throw Error('Unknown or extra argument');
  }
  if (!site || !name || !/^[a-z](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(name)) {
    throw Error('Usage: node cli.mjs SITE [--name static-preview] [--publish --accept-terms --expect DIGEST]');
  }
  if (publish !== terms) throw Error('Publishing requires authorization plus agreement to Cloudflare terms and privacy policy. Read README.md.');
  if (publish && !/^[a-f0-9]{64}$/.test(expected ?? '')) throw Error('Run offline preflight first. Pass --expect DIGEST to publish the reviewed files.');
  return {site, name, publish, expected};
}

export function publicUrl(log, name) {
  const pattern = new RegExp('https://' + name + '\\.[a-z0-9-]+\\.workers\\.dev(?=[/\\s]|$)', 'i');
  const url = log.replace(/\x1b\[[0-9;]*m/g, '').match(pattern)?.[0];
  if (!url) throw Error('Deployment may exist but no public workers.dev URL was returned. Do not retry blindly.');
  return url + '/';
}

async function expiry(config) {
  // Read only expiry timestamps. Never echo config, account IDs, logs or management links.
  const times = [];
  for (const entry of await readdir(config, {recursive:true})) {
    if (entry.split('/').pop() !== 'wrangler-temporary-account.toml') continue;
    const file = await readFile(join(config, entry),'utf8');
    for (const time of file.match(/20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g) ?? []) {
      if (Number.isFinite(Date.parse(time))) times.push(Date.parse(time));
    }
  }
  return times.length ? new Date(Math.min(...times)).toISOString() : null;
}

export async function verify(base, files, request=fetch) {
  for (const {relative,sha256,bytes} of files) {
    const route = relative === 'index.html' ? '' : relative.split('/').map(encodeURIComponent).join('/');
    const url = new URL(route, base);
    const get = headers => request(url,{redirect:'error',signal:AbortSignal.timeout(30000),headers});
    const response = await get({});
    if (response.status !== 200 || hash(new Uint8Array(await response.arrayBuffer())) !== sha256) {
      throw Error('Public site verification failed');
    }
    if (/\.(mp4|webm|mp3|m4a|ogg|wav)$/i.test(relative)) {
      const end = Math.min(1,bytes.length-1);
      const res = await get({Range:'bytes=0-'+end});
      if (res.status !== 206 || res.headers.get('content-range') !== 'bytes 0-'+end+'/'+bytes.length ||
          !bytes.subarray(0,end+1).equals(Buffer.from(await res.arrayBuffer()))) {
        throw Error('Media byte range verification failed');
      }
    }
  }
}

export async function deploy(files, name, run=spawnSync) {
  const root = await mkdtemp(join(tmpdir(),'cf-temporary-'));
  try {
    const site = join(root,'assets');
    const home = join(root,'home');
    const config = join(home,'.config');
    await mkdir(config,{recursive:true, mode:0o700});
    for (const file of files) {
      const target = join(site,file.relative);
      await mkdir(dirname(target),{recursive:true, mode:0o700});
      await writeFile(target,file.bytes,{flag:'wx',mode:0o600});
    }
    await writeFile(join(root,'worker.mjs'), await readFile(new URL('./worker.mjs',import.meta.url)));
    await writeFile(join(root,'wrangler.jsonc'), JSON.stringify({
      name, main:'worker.mjs', compatibility_date:'2026-04-01',
      assets:{directory:'./assets',binding:'ASSETS',run_worker_first:true,html_handling:'none'}
    }));
    const result = run('npx',['--yes','wrangler@4.156.0','deploy','--temporary','--config','wrangler.jsonc'],{
      cwd:root, encoding:'utf8', timeout:240000, maxBuffer:2*1024*1024,
      stdio:['ignore','pipe','pipe'],
      env:{
        PATH:process.env.PATH, HOME:home, XDG_CONFIG_HOME:config, XDG_CACHE_HOME:join(home,'.cache'),
        npm_config_cache:join(home,'.npm'), TMPDIR:root, WRANGLER_LOG_PATH:join(home,'logs'),
        WRANGLER_SEND_METRICS:'false', CI:'true', NO_COLOR:'1'
      }
    });
    if (result.status !== 0) throw Error('Temporary deployment failed. Check npx, network and Cloudflare limits. Raw output withheld.');
    const url = publicUrl(result.stdout + '\n' + result.stderr, name);
    const expiresAt = await expiry(config).catch(() => null);
    return {url, expiresAt};
  } finally {
    await rm(root,{force:true,recursive:true});
  }
}

async function main() {
  process.umask(0o077);
  const options = parse(process.argv.slice(2));
  const files = await snapshot(options.site);
  const plan = manifest(files);
  if (!options.publish) {
    console.log(JSON.stringify({published:false, name:options.name,...plan},null,2));
    return;
  }
  if (options.expected !== plan.digest) throw Error('Site changed since review. Inspect a fresh preflight before publishing.');
  const receipt = await deploy(files, options.name);
  console.log(JSON.stringify(receipt));
  for (const wait of [0,2000,5000,10000]) {
    await delay(wait);
    try {
      await verify(receipt.url, files);
      console.log(JSON.stringify({verified:files.length}));
      return;
    } catch {
      // An edge can still be propagating. Retry reads only, never a second deployment.
    }
  }
  throw Error('Site may be public but content or range checks failed. Do not share until verified.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.code ? 'Local CLI failure: ' + error.code : error.message);
    process.exitCode = 1;
  });
}
