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
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;

// Surface liquide : grands plis sinusoïdaux avec déformation de domaine (animés)
float height(vec2 q, float t) {
  float u = q.x, v = q.y;
  float wx = u + 0.55 * sin(1.7 * v + 0.9 * u + t * 0.35) + 0.25 * sin(3.1 * u - 1.3 * v - t * 0.25);
  float wy = v + 0.35 * sin(2.3 * u + 0.5 + t * 0.2);
  return (0.9 * sin(2.6 * wx + 1.8 * wy + t * 0.15)
        + 0.45 * sin(4.7 * wx - 2.2 * wy + 1.0 - t * 0.3)
        + 0.25 * sin(7.9 * wx + 3.1 * wy + t * 0.45)) * 0.22;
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
  vec2 q = vec2(gl_FragCoord.x / uRes.y, 1.0 - uv.y) * 1.3;
  float t = uTime;

  float e = 0.002;
  float h = height(q, t);
  float dx = (height(q + vec2(e, 0.0), t) - h) / e;
  float dy = (height(q + vec2(0.0, e), t) - h) / e;
  vec3 n = normalize(vec3(-1.6 * dx, -1.6 * dy, 1.0));
  vec3 r = 2.0 * n.z * n - vec3(0.0, 0.0, 1.0);

  // Environnement : noir avec deux bandes de lumière douces
  float band = exp(-pow((r.y + 0.35) / 0.16, 2.0)) + 0.8 * exp(-pow((r.x - 0.45) / 0.13, 2.0));
  float env = 0.05 + band * pow(max(1.0 - r.z, 0.0), 1.2);

  // Irisation façon film mince + teinte aurore de gauche à droite
  float f = 1.0 - n.z;
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (f * 9.0 + h * 6.0 + vec3(0.0, 0.33, 0.67)));
  vec3 irid = 0.55 * film + 0.45 * aurora(uv.x);

  vec3 col = env * (0.15 + 0.85 * irid) * 1.35 + pow(env, 4.0) * 0.4;
  col += f * f * 0.5 * irid * clamp(env * 3.0, 0.0, 1.0);
  col += 0.03 * aurora(uv.x); // léger voile coloré pour ne jamais être noir pur

  float vig = clamp(1.25 - (pow(uv.x - 0.6, 2.0) * 1.4 + pow(uv.y - 0.55, 2.0) * 1.0), 0.0, 1.0);
  col *= vig;
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(0.85)), 1.0);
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

    // 30 images par seconde : le mouvement est lent, on ne voit pas la différence, et le téléphone
    // garde de la marge pour le reste (à 60 ou 120 images, il redessinait la page en continu).
    let raf = 0
    let timer = 0
    let visible = true
    const start = performance.now()
    const loop = (now) => {
      draw((now - start) / 1000 + 8)
      raf = 0
      timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(loop) }, 24)
    }
    const play = () => { if (!raf && !timer && visible && !document.hidden && !reduce) raf = requestAnimationFrame(loop) }
    const pause = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; timer = 0 }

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
      // Pas de loseContext() ici : en StrictMode (dev) le même canvas est remonté
      // juste après et récupérerait un contexte perdu.
      gl.deleteProgram(prog)
      gl.deleteBuffer(buf)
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
