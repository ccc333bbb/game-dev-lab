import {compositor,crop16x9} from './render.js'
import {round,summarize,toAlpha,thresholds,subjectFilter} from './stats.js'

const $=id=>document.getElementById(id)
const video=$('source'), canvas=$('view'), modes=[...document.querySelectorAll('[data-mode]')]
// Snapshot once. Never read the moving video again after running inference.
const snapshot=document.createElement('canvas')
snapshot.width=canvas.width
snapshot.height=canvas.height
const rgb=snapshot.getContext('2d',{alpha:false})
const input=document.createElement('canvas')
input.width=256
input.height=144
const ctx=input.getContext('2d',{alpha:false})
const alpha=new Uint8Array(input.width*input.height)
const isolate=subjectFilter(input.width,input.height)
let model, renderer, source, run, mode=0, generation=0, lastModelTime=0
const mime=window.MediaRecorder && canvas.captureStream &&
  ['video/webm;codecs=vp8','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
const now=()=>performance.now()
const dims=()=>[video.videoWidth,video.videoHeight]

function message(text,error=false) {
  $('status').textContent=text
  $('status').classList.toggle('error',error)
}
function controls(){
  const active=!!source, busy=!!run
  $('open').disabled=$('camera').disabled=!model || busy
  $('stop').disabled=!active
  $('ema').disabled=$('single').disabled=busy
  for(const btn of modes) {
    btn.disabled=busy || !active
    btn.setAttribute('aria-pressed',String(+btn.dataset.mode===mode))
  }
  $('record').disabled=!mime || busy || !source?.warm || mode!==0
}
function cleanupLinks(){
  $('discard').hidden=true
  $('result').textContent='暖機後可開始，錄影不含聲音。'
  $('result').classList.remove('error')
  for(const id of ['movie','report']){
    const link=$(id)
    if(link.href) URL.revokeObjectURL(link.href)
    link.removeAttribute('href')
    link.hidden=true
  }
}
function link(id,blob,name){
  $(id).href=URL.createObjectURL(blob)
  $(id).download=name
  $(id).hidden=false
}

function finish(reason=''){
  if(!run || run.stopping) return
  const r=run
  r.stopping=true
  r.reason=reason
  r.duration=now()-r.start
  clearTimeout(r.timer)
  if(r.recorder.state!=='inactive') r.recorder.stop()
}
function publish(r) {
  if(!r.stopping) finish('錄製器提前停止')
  r.stream.getTracks().forEach(t=>t.stop())
  const movie=new Blob(r.chunks,{type:r.recorder.mimeType || mime})
  const summary=summarize(r.frames,r.duration)
  const reason=r.reason || (!movie.size || !r.frames.length ? '無畫面或錄影資料' :
    r.duration<10000 || r.duration>10500 ? '錄製計時異常' :
    summary.maxGapMs>1000 ? '超過一秒無新畫面' : '')
  const report={
    ...r.meta, summary, thresholds:thresholds(r.frames.length,r.duration,r.meta.cropSize), measurementValid:!reason, invalidReason:reason,
    phoneAcceptance:'pending', mime:movie.type, bytes:movie.size, samples:r.frames
  }
  const base='mr-e0-'+r.meta.startedUtc.replace(/[:.]/g,'-')
  if(movie.size) link('movie',movie,base+(movie.type.includes('mp4')?'.mp4':'.webm'))
  link('report',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),base+'.json')
  $('discard').hidden=false
  $('result').textContent=reason ? '無效 · '+reason :
    (r.meta.input==='file'?'影片預驗':'相機量測')+' · '+summary.fps+' FPS，'+summary.frames+' 幀。請儲存並回看。'
  $('result').classList.toggle('error',!!reason)
  $('progress').style.width='0'
  run=null
  controls()
}
$('record').onclick=()=>{
  if(!source?.warm || run || mode!==0) return
  let stream
  try{
    stream=canvas.captureStream()
    const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000})
    const r={stream,recorder,chunks:[],frames:[],meta:{
      experiment:'E0',startedUtc:new Date().toISOString(),agent:navigator.userAgent,
      input:source.kind,inputSize:dims(),cropSize:crop16x9(...dims()).slice(2),outputSize:[canvas.width,canvas.height],
      model:'selfie_segmenter_landscape/float16/1',delegate:'CPU',ema:$('ema').checked,singleSubject:$('single').checked,
      frameClock:'requestVideoFrameCallback',mode:'composite'
    }}
    recorder.ondataavailable=e=>{if(e.data.size) r.chunks.push(e.data)}
    recorder.onstop=()=>publish(r)
    recorder.onerror=()=>{r.reason='錄製器錯誤'; if(!r.stopping) finish(r.reason)}
    recorder.start()
    cleanupLinks()
    run=r
    r.start=now()
    // Leave a short margin for the encoder's first and last presentation timestamps.
    r.timer=setTimeout(()=>finish(),10150)
    $('result').classList.remove('error')
    $('result').textContent='錄影中，請保持頁面在前景。'
    controls()
  }catch(e){
    stream?.getTracks().forEach(t=>t.stop())
    message('無法錄製 · '+e.message,true)
  }
}
function stop(reason='已停止，可重新選取來源。',error=false){
  generation++
  finish(reason)
  if(source){
    clearTimeout(source.timeout)
    if(source.callback!=null) video.cancelVideoFrameCallback(source.callback)
    if(source.url) URL.revokeObjectURL(source.url)
    source=null
  }
  video.onended=video.onerror=null
  video.pause()
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.srcObject=null
  video.removeAttribute('src')
  video.load()
  rgb.clearRect(0,0,snapshot.width,snapshot.height)
  ctx.clearRect(0,0,input.width,input.height)
  alpha.fill(0)
  renderer?.clear()
  $('tag').textContent='晨霧村景'
  for(const id of ['fps','infer','draw']) $(id).textContent='—'
  message(reason,error)
  controls()
}

function schedule(s) {
  s.callback=video.requestVideoFrameCallback((_,meta)=>{
    if(source!==s) return
    try {
      if(meta.mediaTime>s.lastMedia) {
        processFrame(s,meta.mediaTime)
        s.lastMedia=meta.mediaTime
      }
      schedule(s)
    } catch(e){ stop(e.message,true) }
  })
}
function processFrame(s,mediaTime){
  const start=now()
  const size=dims(), crop=crop16x9(...size)
  if(run && String(run.meta.inputSize)!==String(size)) finish('輸入尺寸變更')
  rgb.drawImage(video,...crop,0,0,snapshot.width,snapshot.height)
  ctx.drawImage(snapshot,0,0,input.width,input.height)
  lastModelTime=Math.max(Math.floor(start),lastModelTime+1)
  let foreground, inferred
  model.segmentForVideo(input,lastModelTime,({confidenceMasks})=>{
    const mask=confidenceMasks?.at(-1)
    if(!mask || mask.width!==input.width || mask.height!==input.height) throw Error('沒有可用的人物遮罩')
    const values=mask.getAsFloat32Array()
    inferred=now()
    foreground=toAlpha(values,alpha,$('ema').checked && s.lastMedia>=0)
  })
  if(inferred===undefined) throw Error('沒有取得推論結果')
  const matte=$('single').checked ? isolate(alpha) : alpha
  if(matte!==alpha) {
    let count=0
    for(const a of matte) if(a>=128) count++
    foreground=round(100*count/matte.length)
  }
  renderer.draw(snapshot,matte,mode)
  const end=now()
  const sample={mediaMs:round(mediaTime*1000),inferenceMs:round(inferred-start),
    submitMs:round(end-inferred),foregroundPct:foreground}
  if(run && !run.stopping){
    run.frames.push({...sample,atMs:round(end-run.start)})
    $('progress').style.width=Math.min(100,(end-run.start)/101.5)+'%'
  }
  if(!s.first){
    clearTimeout(s.timeout)
    s.first=start
    s.window=start
    $('tag').textContent=(s.kind==='file'?'本機影片':'前鏡頭')+' · '+size.join(' × ')
    message((crop[2]<1280 || crop[3]<720 ? '裁切來源低於 720p。' : '')+
      (mime?'保持合成模式可錄製。':'此瀏覽器不支援本機錄製。'))
  }
  s.samples.push({...sample,atMs:end-s.window})
  if(end-s.window>=1000){
    const m=summarize(s.samples,end-s.window)
    $('fps').textContent=m.fps.toFixed(1)
    $('infer').textContent=m.inferenceMs.p50
    $('draw').textContent=m.submitMs.p50
    s.samples=[]
    s.window=end
    s.warm=true
    controls()
  }
}
async function start(file){
  cleanupLinks()
  mode=0
  stop('正在等待影像…')
  const token=generation
  const s={kind:file?'file':'camera',samples:[],lastMedia:-1}
  source=s
  controls()
  try{
    if(file){
      s.url=URL.createObjectURL(file)
      video.src=s.url
    }else{
      if(!isSecureContext || !navigator.mediaDevices) throw Error('相機需要受信任的 HTTPS 或 localhost。')
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}
      })
      if(token!==generation){stream.getTracks().forEach(t=>t.stop()); return}
      stream.getVideoTracks()[0].onmute=()=>{if(source===s && run) finish('相機訊號中斷')}
      stream.getVideoTracks()[0].onended=()=>{if(source===s) stop('相機已斷線',true)}
      video.srcObject=stream
    }
    s.timeout=setTimeout(()=>{if(source===s) stop('影像載入逾時，請重試。',true)},15000)
    video.onended=()=>stop('影片已結束，可再次選取影片。')
    video.onerror=()=>stop('無法解碼，請換用 H.264 MP4。',true)
    await video.play()
    if(token===generation) schedule(s)
  }catch(e){ if(token===generation) stop('無法開啟影像 · '+e.message,true) }
}

for(const btn of modes) btn.onclick=()=>{mode=+btn.dataset.mode; controls()}
$('discard').onclick=cleanupLinks
$('open').onclick=()=>$('file').click()
$('file').onchange=()=>{
  const file=$('file').files[0]
  $('file').value=''
  if(file) start(file)
}
$('camera').onclick=()=>start()
$('stop').onclick=()=>stop()
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && source) stop('已切到背景，影像已停止。')
})
window.addEventListener('pagehide',()=>{if(source) stop(); cleanupLinks()})
canvas.addEventListener('webglcontextlost',()=>{
  model?.close()
  model=null
  stop('繪圖環境中斷，請重新載入。',true)
})

async function init(){
  controls()
  if(!video.requestVideoFrameCallback) throw Error('瀏覽器不支援逐幀計時，請更新。')
  const scene=new Image()
  scene.src='dawn.svg'
  const [vision]=await Promise.all([import('./runtime/vision.mjs'),scene.decode()])
  renderer=compositor(canvas,scene)
  const files=await vision.FilesetResolver.forVisionTasks('./runtime/wasm')
  message('正在初始化人物分割…')
  const engine=await vision.ImageSegmenter.createFromOptions(files,{
    baseOptions:{modelAssetPath:'./runtime/selfie.tflite',delegate:'CPU'},
    runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false
  })
  return engine
}
let timeout
Promise.race([init(), new Promise((_,reject)=>{
  timeout=setTimeout(()=>reject(Error('模型載入逾時')),30000)
})]).then(engine=>{
  model=engine
  message('已就緒，請選相機或至少 12 秒的影片。')
  controls()
}).catch(e=>message('初始化失敗，請檢查本機資源並重載。'+e.message,true))
  .finally(()=>clearTimeout(timeout))
