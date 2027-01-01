import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, symlink, writeFile} from 'node:fs/promises';
import {existsSync, readdirSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {snapshot, parse, manifest, verify, deploy, publicUrl} from './cli.mjs';
import worker, {ranged} from './worker.mjs';

async function sample(t) {
  const root = await mkdtemp(join(tmpdir(),'public-test-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  await writeFile(join(root,'index.html'), '<p>Sample</p>');
  return root;
}

test('default does not deploy, publication needs explicit flags and a reviewed digest',async t=>{
  const root = await sample(t);
  const call = (...args) => spawnSync(process.execPath,
    [fileURLToPath(new URL('./cli.mjs',import.meta.url)),root,...args],{encoding:'utf8',env:{PATH:''}});
  assert.equal(parse([root]).publish,false);
  for (const flags of [['--publish'],['--accept-terms'],['--publish','--accept-terms']]) {
    assert.throws(() => parse([root,...flags]));
  }
  const plan = JSON.parse(call().stdout);
  assert.equal(plan.published,false);
  assert.equal(plan.digest,manifest(await snapshot(root)).digest);
  await writeFile(join(root,'index.html'),'<p>Changed</p>');
  const changed = call('--publish','--accept-terms','--expect',plan.digest);
  assert.equal(changed.status,1);
  assert.match(changed.stderr,/changed since review/);
});

test('rejects links, extra files, reserved names, credentials and oversize objects',async t=>{
  const root = await sample(t);
  const home = join(root,'index.html');
  const link = join(root,'alias.html');
  await symlink(home,link);
  await assert.rejects(snapshot(root),/Links/);
  await rm(link);
  for (const name of ['.env','secret.js','source.mp4','keys.json','note.txt','private.html']) {
    const candidate = join(root,name);
    await writeFile(candidate,'ignored');
    await assert.rejects(snapshot(root));
    await rm(candidate);
  }
  for (const key of ['claimToken','claim_token','cloudflare_api_token']) {
    await writeFile(home,JSON.stringify({[key]:'sample'+'-only'}));
    await assert.rejects(snapshot(root),/possible secret/);
  }
  await writeFile(home,Buffer.alloc(5*1024*1024+1));
  await assert.rejects(snapshot(root),/5 MiB/);
});

test('only public deployment URL and expiry survive isolated staging',async t=>{
  const root = await sample(t);
  let staging;
  const reply = await deploy(await snapshot(root),'site',(cmd,argv,opts)=>{
    staging = opts.cwd;
    assert.equal(cmd,'npx');
    assert(argv.includes('--temporary'));
    assert(opts.env.HOME.startsWith(staging));
    assert.deepEqual(readdirSync(join(staging,'assets')),['index.html']);
    assert(!('CLOUDFLARE_API_TOKEN' in opts.env));
    assert(!('NODE_OPTIONS' in opts.env));
    writeFileSync(join(opts.env.XDG_CONFIG_HOME,'wrangler-temporary-account.toml'),
      'expiresAt = "2030-05-06T01:23:45Z"');
    return {status:0,stdout:'https://site.example.workers.dev/\n',stderr:'private management link omitted'};
  });
  assert(!existsSync(staging));
  assert.deepEqual(reply,{url:'https://site.example.workers.dev/', expiresAt:'2030-05-06T01:23:45.000Z'});
  assert.throws(()=>publicUrl('https://site.example.workers.dev.example.org','site'));
  await assert.rejects(deploy(await snapshot(root),'site',(_cmd,_args,opts)=>{
    staging = opts.cwd;
    return {status:1,stderr:'sensitive error'};
  }),/Raw output withheld/);
  assert(!existsSync(staging));
});

test('Range includes first two bytes, middle, suffix, open end, unsatisfiable request and HEAD',async()=>{
  for (const [range,status,body] of [['bytes=0-1',206,'ab'],['bytes=2-4',206,'cde'],
      ['bytes=-2',206,'ef'],['bytes=3-',206,'def'],['bytes=3-100',206,'def'],
      ['bytes=6-',416,''],['bytes=2-1',416,''],['bytes=-0',416,''],[null,200,'abcdef']]) {
    const bytes = new TextEncoder().encode('abcdef');
    const r = ranged(bytes,range,'video/mp4');
    assert.equal(r.status,status);
    assert.equal(await r.text(),body);
    if (status===416) assert.equal(r.headers.get('Content-Range'),'bytes */6');
  }
  const head = ranged(new Uint8Array(4),null,'video/mp4',true);
  assert.equal(head.headers.get('Content-Length'),'4');
  assert.equal(await head.text(),'');
});

test('Worker and verifier agree on root, hash and byte ranges', async t=>{
  const root = await sample(t);
  await writeFile(join(root,'sample.mp4'),'abcdef');
  const files = await snapshot(root);
  const env = {ASSETS:{async fetch(req) {
    const file = files.find(f => '/'+f.relative===new URL(req.url).pathname);
    return new Response(file?.bytes,{status:file ? 200 : 404});
  }}};
  const get = (url,options) => worker.fetch(new Request(url,options),env);
  const base = 'https://example.invalid/';
  await verify(base,files,get);
  assert.match((await get(base)).headers.get('X-Robots-Tag'), /noindex/);
  assert.equal((await get(base,{method:'POST'})).status,405);
  await assert.rejects(verify(base,files,async()=>new Response('different')), /verification failed/);
});
