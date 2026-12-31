import {createHash} from 'node:crypto'
import {readFile, writeFile, copyFile, cp, mkdir} from 'node:fs/promises'

const url = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite'
const expected = '490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e'
const runtime = 'public/runtime'
const path = runtime + '/selfie.tflite'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
await mkdir(runtime, {recursive:true})
const local = await readFile(path).catch(e => { if (e.code !== 'ENOENT') throw e })
if (local && hash(local) !== expected) throw Error('模型校驗失敗，請先將現有模型移出 runtime 再重新執行')
if (!local) {
  const response = await fetch(url, {signal: AbortSignal.timeout(60000)})
  if (!response.ok) throw Error('Model HTTP ' + response.status)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (hash(bytes) !== expected) throw Error('Unexpected model SHA-256')
  await writeFile(path, bytes, {flag:'wx'})
}
const pkg = 'node_modules/@mediapipe/tasks-vision'
await copyFile(pkg + '/vision_bundle.mjs', runtime + '/vision.mjs')
await cp(pkg + '/wasm', runtime + '/wasm', {recursive:true})
console.log('MediaPipe ready · Selfie landscape v1', expected)
