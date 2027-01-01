import test from 'node:test'
import assert from 'node:assert/strict'
import {summarize,toAlpha,thresholds,subjectFilter} from '../public/stats.js'
import {crop16x9} from '../public/render.js'

test('FPS includes idle time at both ends and excludes redraws',()=>{
  const r=summarize([100,200,400].map((atMs,i)=>({atMs,inferenceMs:3-i,submitMs:i,foregroundPct:20})),1000)
  assert.equal(r.fps,3)
  assert.equal(r.maxGapMs,600)
  assert.deepEqual(r.inferenceMs,{p50:2,p95:3})
  assert.equal(summarize([],10000).fps,0)
  assert.equal(summarize([],0).submitMs.p95,null)
})
test('a rounded 20 FPS or an upscaled input cannot pass the thresholds',()=>{
  assert.deepEqual(thresholds(200,10002,[1280,720]),{native720p:true,atLeast20fps:false})
  assert.deepEqual(thresholds(200,10000,[640,360]),{native720p:false,atLeast20fps:true})
  assert.deepEqual(thresholds(200,10000,[1280,720]),{native720p:true,atLeast20fps:true})
})
test('mask polarity, history and moving edges',()=>{
  const bytes=new Uint8Array(4)
  assert.equal(toAlpha([0,.4,.8,1],bytes,false),50)
  assert.deepEqual([...bytes],[0,102,204,255])
  toAlpha([1,.5,.7,0],bytes,true)
  assert.deepEqual([...bytes],[255,118,188,0])
  assert.throws(()=>toAlpha([],bytes,false))
})
test('same centered crop for segmentation and video',()=>{
  assert.deepEqual(crop16x9(1280,720),[0,0,1280,720])
  assert.deepEqual(crop16x9(640,480),[0,60,640,360])
  assert.deepEqual(crop16x9(1440,720),[80,0,1280,720])
})
test('single subject removes islands without joining opposite sides or changing history',()=>{
  const filter=subjectFilter(4,2)
  const mask=Uint8Array.from([0,0,0,255,255,180,85,0])
  assert.deepEqual([...filter(mask)],[0,0,0,0,255,180,85,0])
  assert.equal(mask[3],255)
  assert.deepEqual([...filter(new Uint8Array(8))],Array(8).fill(0))
  assert.deepEqual([...filter(Uint8Array.from([20,0,0,0,0,70,80,0]))],[0,0,0,0,0,70,80,0])
})
