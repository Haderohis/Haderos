import { useEffect, useRef, useState } from 'react'
import chromeFallback from '../assets/chrome-liquide.jpg'

// Fond animé « chrome liquide » en WebGL : surface noire ondulante, reflets
// irisés teintés de l'accent aurore (cyan → lavande → rose → orange).
// - Se met en pause quand l'onglet est caché ou que la carte sort de l'écran.
// - Une seule image fixe si l'utilisateur préfère réduire les animations.
// - Sans WebGL, l'image fixe chrome-liquide.jpg prend le relais.

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return v;
}
// Hauteur de la surface liquide (plis lents + déformation de domaine)
float height(vec2 p, float t) {
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.10)), fbm(p + vec2(5.2, 1.3) - t * 0.08));
  vec2 w = p + 1.6 * q;
  return sin(w.x * 2.2 + w.y * 1.3 + t * 0.35) * 0.5 + fbm(w * 1.4 - t * 0.05) * 0.9;
}
vec3 aurora(float x) {
  vec3 c1 = vec3(0.498, 0.831, 0.941); // #7FD4F0
  vec3 c2 = vec3(0.718, 0.663, 0.969); // #B7A9F7
  vec3 c3 = vec3(0.953, 0.651, 0.784); // #F3A6C8
  vec3 c4 = vec3(1.000, 0.541, 0.298); // #FF8A4C
  x = clamp(x, 0.0, 1.0) * 3.0;
  if (x < 1.0) return mix(c1, c2, x);
  if (x < 2.0) return mix(c2, c3, x - 1.0);
  return mix(c3, c4, x - 2.0);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy / uRes.y) * 1.6;
  float t = uTime;

  float e = 0.004;
  float h = height(p, t);
  float hx = height(p + vec2(e, 0.0), t) - h;
  float hy = height(p + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e * 0.09, -hy / e * 0.09, 1.0));

  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  // Environnement : noir avec deux bandes lumineuses douces
  float band = exp(-pow((r.y - 0.30) / 0.13, 2.0)) + 0.6 * exp(-pow((r.x + 0.40) / 0.11, 2.0));
  float env = 0.015 + band * pow(1.0 - abs(r.z), 1.2);

  // Irisation façon film mince + teinte aurore qui suit la largeur
  float facing = 1.0 - n.z;
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (facing * 7.0 + h * 1.5 + vec3(0.0, 0.33, 0.67)));
  vec3 tint = aurora(uv.x * 0.9 + 0.05 + 0.1 * sin(t * 0.2));
  vec3 irid = mix(film, tint, 0.5);

  vec3 col = env * (0.12 + 0.88 * irid) * 1.2 + pow(env, 4.0) * 0.35;
  col += pow(facing, 2.0) * 0.35 * irid * clamp(env * 3.0, 0.0, 1.0);

  // Assombrit à gauche et en bas pour garder le texte lisible
  col *= mix(0.35, 1.0, smoothstep(0.0, 0.75, uv.x));
  col *= mix(0.55, 1.0, smoothstep(0.0, 0.6, uv.y));
  gl_FragColor = vec4(col, 1.0);
}
`

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('LiquidShader:', gl.getShaderInfoLog(s))
    return null
  }
  return s
}

export default function LiquidShader({ className = '' }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false })
    if (!gl) { setFallback(true); return }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) { setFallback(true); return }
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Résolution réduite : le rendu est flou par nature, ça économise la batterie
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6

    const resize = () => {
      const { width, height } = wrap.getBoundingClientRect()
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
    }
    resize()
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(8) })
    ro.observe(wrap)

    const draw = (t) => {
      gl.uniform1f(uTime, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    let raf = 0
    let visible = true
    const start = performance.now()
    const loop = (now) => {
      draw((now - start) / 1000 + 8)
      raf = requestAnimationFrame(loop)
    }
    const play = () => { if (!raf && visible && !document.hidden && !reduce) raf = requestAnimationFrame(loop) }
    const pause = () => { cancelAnimationFrame(raf); raf = 0 }

    if (reduce) draw(8)
    else play()

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      visible ? play() : pause()
    })
    io.observe(wrap)
    const onVis = () => (document.hidden ? pause() : play())
    document.addEventListener('visibilitychange', onVis)

    return () => {
      pause()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])

  return (
    <div
      ref={wrapRef}
      className={`absolute inset-0 bg-black bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url(${chromeFallback})` }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={`absolute inset-0 w-full h-full ${fallback ? 'hidden' : ''}`} />
    </div>
  )
}
