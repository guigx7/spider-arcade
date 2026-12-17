import { useEffect, useRef } from 'react'
import { isReduced, onSystemMotionChange, useSettings } from '../../store/settingsStore'
import { THEMES } from '../../themes/themes'

/**
 * Fundo vivo: seda escorrendo por trás de uma teia, desenhado em baixa
 * resolução, com cores em degraus e pontilhado ordenado. Sem WebGL fica o
 * gradiente estático do CSS.
 */
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAGMENT = `
precision highp float;
uniform vec2 size; uniform float time; uniform vec3 c0,c1,c2,c3;
float bayer(vec2 p){
  p=mod(floor(p),4.);
  float a=mod(p.x+p.y*2.,4.), b=mod(p.x*2.+p.y*3.,4.);
  return fract((a*4.+b)/16.+.03);
}
float silk(vec2 p){
  float t=time*.055;
  for(int i=0;i<4;i++){
    float k=float(i)+1.;
    p+=vec2(sin(p.y*1.35*k+t*2.1+k*1.7),cos(p.x*1.15*k-t*1.6+k*.9))*.42/k;
  }
  return .5+.5*sin(p.x*1.6+p.y*1.1+t);
}
void main(){
  vec2 px=gl_FragCoord.xy;
  vec2 p=(px-.5*size)/size.y;
  float s=silk(p*2.2);
  // Teia: raios e anéis levemente caídos entre eles, girando devagar.
  vec2 q=p-vec2(.28,.12); float ang=atan(q.y,q.x)+time*.008, d=length(q);
  float seg=abs(fract(ang/6.28318*14.)-.5)*2.;
  float ray=smoothstep(.06/max(d*9.,.4),0.,1.-seg)*smoothstep(1.5,.1,d);
  float ring=abs(fract(d*(7.+.9*(1.-seg*seg)))-.5)*2.;
  float thread=max(ray,smoothstep(.9,1.,ring)*smoothstep(1.4,.15,d));
  float v=s*.86+thread*.16+.1*(1.-length(p));
  v=clamp(v,0.,1.)*6.; v=(floor(v)+step(bayer(px),fract(v)))/6.;
  vec3 left=mix(c0,c1,smoothstep(.15,.85,v));
  vec3 right=mix(c0,mix(c2,c3,smoothstep(.55,1.,v)),smoothstep(.1,.8,v));
  float side=clamp(.5+p.x*.75-p.y*.35+(s-.5)*.5,0.,1.);
  side=(floor(side*5.)+step(bayer(px+2.),fract(side*5.)))/5.;
  gl_FragColor=vec4(mix(left,right,clamp(side,0.,1.)),1.);
}`
const PIXEL = 4
const FRAME_MS = 1000 / 24

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!canvas || !gl) return
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
    }
    const vs = compile(gl.VERTEX_SHADER, VERTEX)
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT)
    const program = gl.createProgram()
    if (!vs || !fs) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const uniform = (name: string) => gl.getUniformLocation(program, name)
    const uSize = uniform('size'), uTime = uniform('time')
    const uColors = ['c0', 'c1', 'c2', 'c3'].map(uniform)

    let frame = 0
    let last = 0
    let clock = 40
    const draw = () => {
      gl.uniform1f(uTime, clock)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < FRAME_MS) return
      clock += Math.min(0.1, (now - last) / 1000)
      last = now
      draw()
    }
    const refresh = () => {
      cancelAnimationFrame(frame)
      canvas.width = Math.ceil(innerWidth / PIXEL)
      canvas.height = Math.ceil(innerHeight / PIXEL)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uSize, canvas.width, canvas.height)
      THEMES[useSettings.getState().theme].backdrop.forEach((c, i) => { gl.uniform3fv(uColors[i] ?? null, rgb(c)) })
      draw()
      if (!isReduced() && !document.hidden) frame = requestAnimationFrame(loop)
    }
    refresh()
    addEventListener('resize', refresh)
    document.addEventListener('visibilitychange', refresh)
    const offMotion = onSystemMotionChange(refresh)
    const offSettings = useSettings.subscribe((s, old) => { if (s.theme !== old.theme || s.motion !== old.motion) refresh() })
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('resize', refresh)
      document.removeEventListener('visibilitychange', refresh)
      offMotion()
      offSettings()
    }
  }, [])
  return <canvas ref={ref} className="backdrop" aria-hidden="true" />
}
