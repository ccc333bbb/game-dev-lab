export const round = n => Math.round(n*100)/100
export function thresholds(frameCount,elapsed,[w,h]){
  return {native720p:w>=1280 && h>=720, atLeast20fps:elapsed>0 && frameCount*1000>=20*elapsed}
}

function percentiles(values) {
  values.sort((a,b)=>a-b)
  const at = p => values.length ? round(values[Math.ceil(values.length*p)-1]) : null
  return {p50:at(.5),p95:at(.95)}
}

export function summarize(frames,durationMs) {
  const gaps=frames.map((f,i)=>f.atMs-(frames[i-1]?.atMs ?? 0))
  gaps.push(durationMs-(frames.at(-1)?.atMs ?? 0))
  return {
    durationMs:round(durationMs), frames:frames.length,
    fps:durationMs>0 ? round(1000*frames.length/durationMs) : 0,
    maxGapMs:round(Math.max(...gaps)),
    inferenceMs:percentiles(frames.map(f=>f.inferenceMs)),
    submitMs:percentiles(frames.map(f=>f.submitMs)),
    foregroundPct:percentiles(frames.map(f=>f.foregroundPct))
  }
}

// Only keep a weak history where the matte is stable, so moving fingers leave less ghosting.
export function toAlpha(values, out, smooth) {
  if (values.length!==out.length) throw Error('遮罩尺寸錯誤')
  let foreground=0
  for(let i=0;i<values.length;i++){
    const value=values[i]*255
    const weight=smooth && Math.abs(value-out[i])<65 ? .38 : 0
    out[i]=Math.round(weight*out[i]+(1-weight)*value)
    if(out[i]>=128) foreground++
  }
  return round(foreground*100/values.length)
}

// E0 has one subject. Keep the largest connected region above the shader's
// lower feather threshold. Filter a copy so it cannot affect next frame's EMA.
export function subjectFilter(width,height) {
  const size=width*height
  const labels=new Uint32Array(size)
  const queue=new Uint32Array(size)
  const output=new Uint8Array(size)
  return mask=>{
    if(mask.length!==size) throw Error('遮罩尺寸錯誤')
    labels.fill(0)
    let id=0, best=0, largest=0, tail
    function add(i){
      if(!labels[i] && mask[i]>56) {
        labels[i]=id
        queue[tail++]=i
      }
    }
    for(let start=0;start<size;start++){
      if(labels[start] || mask[start]<=56) continue
      id++
      tail=0
      add(start)
      for(let k=0;k<tail;k++){
        const i=queue[k], x=i%width
        if(x>0) add(i-1)
        if(x+1<width) add(i+1)
        if(i>=width) add(i-width)
        if(i+width<size) add(i+width)
      }
      if(tail>largest){ largest=tail; best=id }
    }
    for(let i=0;i<size;i++) output[i]=best && labels[i]===best ? mask[i] : 0
    return output
  }
}
