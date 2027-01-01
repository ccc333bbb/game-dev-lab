// Canvas, mask and SVG all use a top-left origin. Crop RGB and model input identically.
export function crop16x9(width,height) {
  const w = Math.min(width,height*16/9), h = w*9/16
  return [(width-w)/2,(height-h)/2,w,h]
}

export function compositor(canvas, scene) {
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false})
  if (!gl) throw Error('需要 WebGL 2，請檢查硬體加速。')
  const program = gl.createProgram()
  function shader(type,code) {
    const s = gl.createShader(type)
    gl.shaderSource(s,code)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program,s)
    gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv;
    void main(){
      vec2 p=vec2(gl_VertexID==1 ? 2.0:0.0,gl_VertexID==2 ? 2.0:0.0);
      uv=vec2(p.x,1.0-p.y);
      gl_Position=vec4(p*2.0-1.0,0.0,1.0);
    }`)
  shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 color;
    uniform sampler2D frame, confidence, background;
    uniform int mode;
    void main(){
      vec3 rgb=texture(frame,uv).rgb;
      vec3 bg=texture(background,uv).rgb;
      float a=smoothstep(0.22,0.78,texture(confidence,uv).r);
      color=vec4(mode==1 ? rgb : mode==2 ? vec3(a) : mix(bg,rgb,a),1.0);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const modeLoc=gl.getUniformLocation(program,'mode')
  const tex=gl.TEXTURE_2D
  for (const [i,name] of ['frame','confidence','background'].entries()) {
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(tex,gl.createTexture())
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program,name),i)
  }
  gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene)
  gl.activeTexture(gl.TEXTURE1)
  gl.texStorage2D(tex,1,gl.R8,256,144)
  return {
    clear(){
      gl.clearColor(0,0,0,0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(tex,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    },
    draw(frame,mask,mode){
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame)
      gl.activeTexture(gl.TEXTURE1)
      gl.texSubImage2D(tex,0,0,0,256,144,gl.RED,gl.UNSIGNED_BYTE,mask)
      gl.uniform1i(modeLoc,mode)
      gl.drawArrays(gl.TRIANGLES,0,3)
      if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error('WebGL 合成失敗，請重新載入。')
    }
  }
}
