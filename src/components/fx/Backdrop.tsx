import { useEffect, useRef } from 'react'
import { drain } from '../../animation/energy'
import { isReduced, onSystemMotionChange, useSettings } from '../../store/settingsStore'
import { THEMES, type Scene } from '../../themes/themes'

/**
 * Fundo vivo: seda escorrendo por trás de uma teia, desenhado em baixa
 * resolução, com cores em degraus e pontilhado ordenado. Sem WebGL fica o
 * gradiente estático do CSS.
 */
const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const HEAD = `
precision highp float;
uniform vec2 size; uniform float time; uniform vec3 c0,c1,c2,c3;
float bayer(vec2 p){
  p=mod(floor(p),4.);
  float a=mod(p.x+p.y*2.,4.), b=mod(p.x*2.+p.y*3.,4.);
  return fract((a*4.+b)/16.+.03);
}
`
const SILK = `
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
/** Tinta espessa girando em torno do centro: duas cores que se empurram e sulcos escuros entre elas. */
const VORTEX = `
void main(){
  vec2 px=gl_FragCoord.xy;
  vec2 p=(px-.5*size)/size.y;
  float d=length(p), t=time*.12;
  float a=atan(p.y,p.x)+2.6/(d*1.7+.42)-t*.55;
  vec2 q=vec2(cos(a),sin(a))*(d*4.2+.4);
  for(int i=0;i<4;i++){
    float k=float(i)+1.;
    q+=vec2(sin(q.y*1.05+t+k*1.9),cos(q.x*.95-t*.8+k*2.3))*.78/sqrt(k);
  }
  float n=.5+.5*sin(q.x*1.15+q.y*.75);
  float m=.5+.5*sin(q.y*1.5-q.x*.55+1.1);
  float paint=(floor(smoothstep(.3,.7,n)*4.)+step(bayer(px),fract(smoothstep(.3,.7,n)*4.)))/4.;
  float groove=(floor(smoothstep(.42,.95,m)*5.)+step(bayer(px+1.),fract(smoothstep(.42,.95,m)*5.)))/5.;
  float shine=step(.62+bayer(px)*.3,smoothstep(.8,1.,1.-abs(n-.2)*2.2)*(1.-groove));
  vec3 col=mix(c1,c2,clamp(paint,0.,1.));
  col=mix(col,mix(c3,c2*1.6,paint),shine*.45);
  col=mix(col,c0,clamp(groove,0.,1.)*.9);
  col*=mix(1.,.5,step(bayer(px+3.),smoothstep(.45,1.1,d)));
  gl_FragColor=vec4(col,1.);
}`
/** Noite de tarô: nebulosa, estrelas que piscam e um sol com a lua dentro, girando devagar. */
const ASTRAL = `
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4571.7);}
float cloud(vec2 p){
  float t=time*.03;
  for(int i=0;i<3;i++){float k=float(i)+1.;p+=vec2(sin(p.y*1.2*k+t+k),cos(p.x*1.1*k-t+k*2.))*.5/k;}
  return .5+.5*sin(p.x*1.3+p.y*1.7);
}
void main(){
  vec2 px=gl_FragCoord.xy;
  vec2 p=(px-.5*size)/size.y;
  float v=clamp(cloud(p*1.7)*.75+.25-p.y*.35,0.,1.)*5.;
  v=(floor(v)+step(bayer(px),fract(v)))/5.;
  vec3 col=mix(c0,c1,smoothstep(.1,.75,v));
  float haze=smoothstep(.6,1.05,v)*smoothstep(1.2,.1,length(p-vec2(.3,.05)));
  col=mix(col,c2,step(bayer(px+2.),haze)*.6);
  vec2 cell=floor(px/11.), in_=mod(px,11.)-5.;
  float h=hash(cell), tw=.5+.5*sin(time*(.6+h*1.6)+h*40.);
  vec2 o=floor(vec2(hash(cell+3.),hash(cell+7.))*6.-3.);
  vec2 s=abs(floor(in_-o));
  float big=step(.972,h);
  float star=step(.86,h)*step(s.x+s.y,.5)+big*step(min(s.x,s.y),.5)*step(s.x+s.y,1.5+tw);
  col=mix(col,mix(c3,vec3(1.,.96,.84),h),clamp(star,0.,1.)*(.3+.7*tw));
  vec2 q=p-vec2(.4,.02); float d=length(q), a=atan(q.y,q.x)+time*.02;
  float seg=abs(fract(a/6.28318*16.)-.5)*2.;
  float odd=step(.5,fract(a/6.28318*8.));
  float tip=mix(.40,.52,odd);
  float ray=step(.3,d)*step(seg,1.-(d-.3)/(tip-.3)*1.)*step(d,tip);
  float edge=ray*(1.-step(seg,.82-(d-.3)/(tip-.3)*1.));
  float ringA=step(abs(d-.285),.004)+step(abs(d-.565),.0035)+step(abs(d-.585),.002);
  float dots=step(abs(d-.625),.006)*step(.8,abs(fract(a/6.28318*32.)-.5)*2.);
  col=mix(col,c3,clamp(edge*.55+ray*.12*step(.5,bayer(px))+ringA*.6+dots*.8,0.,1.));
  float disc=step(d,.262), moon=disc*step(.215,length(q-vec2(.095,.03)));
  col=mix(col,c0,disc*.55);
  col=mix(col,mix(c3,c3*.62,step(bayer(px),smoothstep(-.1,-.27,q.y-q.x*.2))),moon*.7);
  gl_FragColor=vec4(col,1.);
}`
const SCENES: Record<Scene, string> = { silk: HEAD + SILK, vortex: HEAD + VORTEX, astral: HEAD + ASTRAL }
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
    if (!vs) return
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)

    interface Program { readonly handle: WebGLProgram; readonly size: WebGLUniformLocation | null; readonly time: WebGLUniformLocation | null; readonly colors: readonly (WebGLUniformLocation | null)[] }
    // Cada cena é compilada só quando o tema dela é usado pela primeira vez.
    const programs = new Map<Scene, Program>()
    const programFor = (scene: Scene): Program | null => {
      const known = programs.get(scene)
      if (known) return known
      const fs = compile(gl.FRAGMENT_SHADER, SCENES[scene])
      if (!fs) return null
      const handle = gl.createProgram()
      gl.attachShader(handle, vs)
      gl.attachShader(handle, fs)
      gl.bindAttribLocation(handle, 0, 'p')
      gl.linkProgram(handle)
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) return null
      const uniform = (name: string) => gl.getUniformLocation(handle, name)
      const program = { handle, size: uniform('size'), time: uniform('time'), colors: ['c0', 'c1', 'c2', 'c3'].map(uniform) }
      programs.set(scene, program)
      return program
    }
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    let active: Program | null = null
    let frame = 0
    let last = 0
    let clock = 40
    const draw = () => {
      if (!active) return
      gl.uniform1f(active.time, clock)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < FRAME_MS) return
      const dt = Math.min(0.1, (now - last) / 1000)
      clock += dt * drain(dt)
      last = now
      draw()
    }
    const refresh = () => {
      cancelAnimationFrame(frame)
      canvas.width = Math.ceil(innerWidth / PIXEL)
      canvas.height = Math.ceil(innerHeight / PIXEL)
      gl.viewport(0, 0, canvas.width, canvas.height)
      const theme = THEMES[useSettings.getState().theme]
      active = programFor(theme.scene)
      if (!active) return
      const { handle, size, colors } = active
      gl.useProgram(handle)
      gl.uniform2f(size, canvas.width, canvas.height)
      theme.backdrop.forEach((c, i) => { gl.uniform3fv(colors[i] ?? null, rgb(c)) })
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
