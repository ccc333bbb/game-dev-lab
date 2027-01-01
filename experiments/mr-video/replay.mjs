// Local files are supplied through the file picker, never via an HTTP upload.
import {chromium} from 'playwright-core'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises'
import {dirname,sep} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [file,out,variant='single']=process.argv.slice(2)
assert(['single','all'].includes(variant),'Choose single or all')
if (!file || !out) throw Error('Usage: npm run replay -- /path/clip.mp4 /path/new-evidence-directory')
const root=await realpath('public')
for(const path of [await realpath(file),await realpath(dirname(out))]) {
  assert(!path.startsWith(root+sep) && path!==root,'Keep footage outside public/')
}
await mkdir(out,{recursive:false})
const sha256=createHash('sha256').update(await readFile(file)).digest('hex')
const server=spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1','--directory','public'],{stdio:['ignore','pipe','inherit']})
let browser
try{
  const line=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('local server exited')})])
  const port=String(line[0]).match(/port (\d+)/)?.[1]
  assert(port,'loopback port unavailable')
  const url='http://127.0.0.1:'+port
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-device-for-media-stream']})
  const context=await browser.newContext({viewport:{width:1420,height:950},acceptDownloads:true})
  const errors=[]
  await context.route('**/*',route=>{
    const addr=new URL(route.request().url())
    if(addr.origin===url || ['blob:','data:'].includes(addr.protocol)) return route.continue()
    errors.push(addr.origin)
    return route.abort()
  })
  const page=await context.newPage()
  page.on('pageerror',err=>{errors.push(err.message);console.error(err)})
  page.on('console',msg=>{if(['error','warning'].includes(msg.type())) console.log(msg.text().slice(0,350))})
  page.setDefaultTimeout(25000)
  await page.goto(url)
  const state=async()=>page.locator('#status').innerText()
  try{
    await page.waitForSelector('#open:enabled, #status.error')
    console.log('Chrome',browser.version(),await state())
    assert(await page.isEnabled('#open'),await state())
    await page.locator('#single').setChecked(variant==='single')
    await page.screenshot({path:out+'/ready.png',fullPage:true})
    await page.setInputFiles('#file',file)
    await page.waitForSelector('#record:enabled, #status.error')
    assert(await page.isEnabled('#record'),await state())
    await page.click('#record')
    assert(await page.isDisabled('#ema') && await page.isDisabled('#open'))
    await page.waitForTimeout(4600)
    await page.screenshot({path:out+'/running.png',fullPage:true})
    await page.waitForSelector('#report:visible')
    async function save(id,base){
      const waiting=page.waitForEvent('download')
      await page.click('#'+id)
      const d=await waiting
      const path=out+'/'+base+'.'+d.suggestedFilename().split('.').at(-1)
      await d.saveAs(path)
      return path
    }
    const report=JSON.parse(await readFile(await save('report','measurement')))
    console.log('measurement',report.summary,report.invalidReason)
    const path=await save('movie','composite')
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
      'stream=codec_type,codec_name,width,height,nb_read_frames:format=duration','-of','json',path]))
    assert.equal(probe.streams.length,1)
    const {width,height,codec_name,nb_read_frames}=probe.streams[0]
    const seconds=Number(probe.format.duration)
    const encoded={codec_name,width,height,seconds,frames:Number(nb_read_frames),fps:Number(nb_read_frames)/seconds}
    console.log('encoded',encoded)
    assert.deepEqual([width,height],[1280,720])
    assert(seconds>=10 && seconds<=10.6 && encoded.frames>0,'Check recording duration and frame count')
    assert(report.measurementValid)
    assert.equal(report.input,'file')
    assert.equal(report.singleSubject,variant==='single')
    assert.equal(report.phoneAcceptance,'pending')
    assert(report.samples.every((f,i,a)=>!i || f.mediaMs>a[i-1].mediaMs))
    assert(report.summary.foregroundPct.p50>1 && report.summary.foregroundPct.p50<98)
    assert.deepEqual(report.outputSize,[1280,720])
    if(await page.isEnabled('#stop')) await page.click('#stop')
    await page.setViewportSize({width:390,height:844})
    await page.setInputFiles('#file',file)
    await page.waitForSelector('#record:enabled')
    assert(await page.isHidden('#report') && await page.isHidden('#movie'))
    await page.click('[data-mode="2"]')
    await page.waitForTimeout(400)
    assert(await page.isDisabled('#record'))
    await page.screenshot({path:out+'/mask-narrow.png',fullPage:true})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.click('[data-mode="1"]')
    await page.waitForTimeout(300)
    await page.screenshot({path:out+'/input-narrow.png',fullPage:true})
    await page.click('[data-mode="0"]')
    await page.click('#record')
    await page.waitForTimeout(800)
    await page.click('#stop')
    await page.waitForSelector('#report:visible')
    const partial=JSON.parse(await readFile(await save('report','aborted')))
    assert(!partial.measurementValid)
    assert(await page.evaluate(()=>!document.querySelector('video').srcObject && !document.querySelector('video').getAttribute('src')))

    await page.click('#discard')
    assert(await page.isHidden('#report') && await page.isHidden('#movie'))
    // The Chrome instance only has generated video devices. No physical camera.
    await context.grantPermissions(['camera'],{origin:url})
    await page.click('#camera')
    await page.waitForSelector('#record:enabled, #status.error')
    assert(await page.isEnabled('#record'),await state())
    const track=await page.evaluateHandle(()=>document.querySelector('video').srcObject.getVideoTracks()[0])
    await page.click('#stop')
    assert.equal(await track.evaluate(t=>t.readyState),'ended')
    assert.deepEqual(errors,[])
    const meta={encoded,variant,fakeCameraReleased:true,browser:browser.version(),inputSha256:sha256,errors,abortedInvalid:true,narrowLayout:true}
    await writeFile(out+'/checks.json',JSON.stringify(meta,null,2))
    console.log(meta)
  }catch(e){
    console.error(await state(),await page.locator('#result').innerText())
    await page.screenshot({path:out+'/failure.png',fullPage:true})
    throw e
  }
} finally {
  server.kill()
  await browser?.close()
}
