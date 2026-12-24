import { useEffect, useRef, useState } from 'react'
import carpes from '../assets/koi/carpes.webp'
import feuilles from '../assets/koi/feuilles.webp'
import coin from '../assets/koi/coin.webp'
import bassin from '../assets/koi/bassin.webp'

// Encart de l'accueil dans le thème « Bassin de koï » : une eau en WebGL (reflets, réfraction, ombres au
// fond) où nagent les carpes de carpes.webp, et les nénuphars posés par-dessus. Toucher l'eau fait des ronds.
// Mêmes économies que LiquidShader : 30 images/s, pause hors de l'écran, image fixe si animations réduites.

const N = 5 // carpes
const RONDS = 4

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
uniform vec2 uRes;          // taille en pixels CSS
uniform float uDpr, uTime;
uniform sampler2D uTex;     // 2 x 2 carpes, tête à gauche
uniform sampler2D uOmbre;   // les mêmes en tout petit, donc floues : ombres au fond
uniform vec4 uPos[${N}];    // x, y, direction (cos, sin)
uniform vec4 uNage[${N}];   // longueur, courbure, phase, profondeur
uniform vec3 uRond[${RONDS}]; // x, y, âge en secondes

// Pente de la surface : trois houles lentes et les ronds dans l'eau
vec2 pente(vec2 q, float t) {
  vec2 g = vec2(0.0);
  g += vec2(0.8, 0.6) * cos(dot(q, vec2(0.8, 0.6)) * 0.050 + t * 0.9 + 1.3 * sin(q.y * 0.017 + t * 0.3));
  g += vec2(-0.5, 0.86) * cos(dot(q, vec2(-0.5, 0.86)) * 0.071 - t * 1.1 + 1.1 * sin(q.x * 0.023 - t * 0.2));
  g += 0.6 * vec2(0.96, -0.28) * cos(dot(q, vec2(0.96, -0.28)) * 0.113 + t * 1.5);
  g *= 0.22;
  for (int i = 0; i < ${RONDS}; i++) {
    float age = uRond[i].z;
    if (age < 3.5) {
      vec2 d = q - uRond[i].xy;
      float r = length(d), x = r - age * 62.0;
      g += d / max(r, 1.0) * sin(x * 0.34) * exp(-x * x * 0.0032) * exp(-age * 1.25) * 2.4 * smoothstep(0.0, 8.0, r);
    }
  }
  return g;
}

// Filets de lumière au fond du bassin
float filets(vec2 q, float t) {
  q *= 0.030;
  float v = 0.0;
  vec2 w = q;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    w = q * (1.0 + 0.35 * k) + vec2(sin(w.y * 1.6 + t * 0.55 + k * 2.1), cos(w.x * 1.5 - t * 0.48 + k * 1.3)) * 0.85;
    v += 1.0 - abs(sin(w.x + w.y * 0.7) * cos(w.y - w.x * 0.45));
  }
  return pow(v / 3.0, 7.0);
}

// Une carpe au point q : le corps suit la courbe de sa trajectoire et ondule vers la queue
// (position dans sa case ; négatif = en dehors)
vec2 carpe(vec2 q, vec4 pos, vec4 nage) {
  vec2 d = q - pos.xy;
  float len = nage.x;
  if (dot(d, d) > len * len * 0.55) return vec2(-1.0);
  float a = dot(d, pos.zw), l = dot(d, vec2(-pos.w, pos.z));
  l -= 0.5 * nage.y * a * a;
  float u = 0.42 - a / len;
  l += len * (0.006 + 0.060 * u * u) * sin(u * 5.2 - nage.z);
  float v = 0.5 + l / (len * 0.5);
  if (u < 0.0 || u > 1.0 || v < 0.0 || v > 1.0) return vec2(-1.0);
  return vec2(u, v);
}

// Lecture d'une case, fondue à ses bords. Les textures n'ont pas de mipmaps : sur un vrai téléphone, le niveau
// choisi au bord d'un « if » est faux et dessinait un cadre blanc autour de chaque carpe.
vec4 lire(sampler2D tex, vec2 p, float i, float marge) {
  float m = mod(i, 4.0);
  vec2 b = smoothstep(vec2(0.0), vec2(marge, marge * 2.0), min(p, 1.0 - p));
  vec2 c = clamp(p, 0.006, 0.994);
  return texture2D(tex, (c + vec2(mod(m, 2.0), floor(m * 0.5))) * 0.5) * b.x * b.y;
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 uv = q / uRes;
  vec2 g = pente(q, uTime);

  // Fond uni, un peu plus clair d'où vient la lumière
  vec3 eau = mix(vec3(0.082, 0.300, 0.262), vec3(0.022, 0.110, 0.098), smoothstep(-0.1, 1.05, uv.x * 0.45 + uv.y * 0.65));
  float lum = filets(q + g * 14.0, uTime);
  vec3 col = eau * (0.92 + 1.0 * lum);

  // Ombres au fond, puis les carpes, de la plus profonde à la plus proche
  vec2 r = q + g * 3.2;
  float ombre = 0.0;
  for (int i = 0; i < ${N}; i++) {
    ombre = max(ombre, lire(uOmbre, carpe(r - vec2(9.0, 17.0), uPos[i], uNage[i]), float(i), 0.05).a);
  }
  col *= 1.0 - 0.52 * ombre;
  for (int i = 0; i < ${N}; i++) {
    vec4 c = lire(uTex, carpe(r, uPos[i], uNage[i]), float(i), 0.012);
    float prof = uNage[i].w;
    vec3 t = mix(c.rgb * (1.0 + 0.30 * lum), eau * 1.5 * c.a, prof);
    col = t + col * (1.0 - c.a * (1.0 - prof * 0.35));
  }

  // Reflets du ciel à la surface
  float eclat = max(dot(normalize(vec3(-g, 1.6)), normalize(vec3(-0.45, -0.55, 1.0))), 0.0);
  col += vec3(0.55, 0.80, 0.74) * (pow(eclat, 26.0) * 0.10 + pow(eclat, 180.0) * 0.16);

  // Plus sombre en bas à gauche, sous le bonjour
  col *= 1.0 - 0.60 * smoothstep(0.42, 0.92, uv.y) * smoothstep(300.0, 120.0, q.x);
  gl_FragColor = vec4(col, 1.0);
}
`

// Chaque carpe suit un grand ovale dont les virages serrés débordent du cadre.
const ROUTES = [
  { y: 0.60, ay: 0.30, v: 21, ph: 3.30, sens: 1, l: 1, prof: 0.40 },
  { y: 0.36, ay: 0.26, v: 17, ph: 0.10, sens: -1, l: 0.84, prof: 0.30 },
  { y: 0.50, ay: 0.30, v: 25, ph: 0.55, sens: 1, l: 0.92, prof: 0.10 },
  { y: 0.42, ay: 0.24, v: 19, ph: 2.45, sens: -1, l: 1.02, prof: 0.06 },
  { y: 0.54, ay: 0.26, v: 23, ph: 3.95, sens: 1, l: 1.06, prof: 0 },
]

function nager(t, W, H, pos, nage) {
  const base = Math.min(150, 100 + W * 0.055)
  ROUTES.forEach((c, i) => {
    const len = base * c.l, ax = W / 2 + len * 0.45, ay = H * c.ay, w = (c.v / ax) * c.sens
    const a = t * w + c.ph, b = a + 0.5 * Math.sin(a) // l'ovale se déforme un peu : pas de va-et-vient mécanique
    const db = w * (1 + 0.5 * Math.cos(a)), ddb = -w * w * 0.5 * Math.sin(a)
    const x = W / 2 + ax * Math.cos(a), y = H * c.y + ay * Math.sin(b)
    const dx = -ax * w * Math.sin(a), dy = ay * Math.cos(b) * db
    const ddx = -ax * w * w * Math.cos(a), ddy = ay * (Math.cos(b) * ddb - Math.sin(b) * db * db)
    const s = Math.hypot(dx, dy) || 1, k = (dx * ddy - dy * ddx) / (s * s * s), max = 1.1 / len
    pos.set([x, y, dx / s, dy / s], i * 4)
    nage.set([len, Math.max(-max, Math.min(max, k)), t * (2 + c.v * 0.05) + i * 1.7, c.prof], i * 4)
  })
}

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s
  console.warn('KoiPond:', gl.getShaderInfoLog(s))
  return null
}

export default function KoiPond() {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false })
    if (!gl) { setFallback(true); return }
    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) { setFallback(true); return }
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setFallback(true); return }
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(['uRes', 'uDpr', 'uTime', 'uPos', 'uNage', 'uRond', 'uTex', 'uOmbre'].map(n => [n, gl.getUniformLocation(prog, n)]))

    // Transparent tant que l'image n'est pas là : l'eau s'affiche tout de suite, les carpes ensuite
    const texs = [u.uTex, u.uOmbre].map((lieu, n) => {
      const tex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + n)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(lieu, n)
      return tex
    })

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const pos = new Float32Array(N * 4), nage = new Float32Array(N * 4)
    const ronds = Array.from({ length: RONDS }, () => ({ x: 0, y: 0, t: -99 }))
    const debut = performance.now()
    const temps = () => (reduce ? 6 : (performance.now() - debut) / 1000 + 6)
    let W = 1, H = 1

    const draw = () => {
      const t = temps()
      nager(t, W, H, pos, nage)
      gl.uniform1f(u.uTime, t)
      gl.uniform4fv(u.uPos, pos)
      gl.uniform4fv(u.uNage, nage)
      gl.uniform3fv(u.uRond, ronds.flatMap(r => [r.x, r.y, t - r.t]))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const resize = () => {
      W = Math.max(1, wrap.clientWidth); H = Math.max(1, wrap.clientHeight)
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(u.uRes, W, H)
      gl.uniform1f(u.uDpr, dpr)
      draw()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    resize()

    let vivant = true
    const img = new Image()
    img.onload = () => {
      if (!vivant) return
      // Réduite ici à sa taille d'affichage (carpes) ou presque à rien (ombres) : pas besoin de mipmaps
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      ;[Math.min(1024, Math.round(150 * dpr) * 2), 96].forEach((w, n) => {
        const c = document.createElement('canvas')
        c.width = w; c.height = w / 2
        const ctx = c.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, c.width, c.height)
        gl.activeTexture(gl.TEXTURE0 + n)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
      })
      draw()
    }
    img.src = carpes

    // Toucher l'eau : un rond part du doigt
    const zone = wrap.parentElement
    let suivant = 0
    const touche = (e) => {
      const b = wrap.getBoundingClientRect()
      ronds[suivant++ % RONDS] = { x: e.clientX - b.left, y: e.clientY - b.top, t: temps() }
    }
    if (!reduce) zone.addEventListener('pointerdown', touche)

    let raf = 0
    let timer = 0
    let visible = true
    const loop = () => {
      draw()
      raf = 0
      timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(loop) }, 24)
    }
    const play = () => { if (!raf && !timer && visible && !document.hidden && !reduce) raf = requestAnimationFrame(loop) }
    const pause = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; timer = 0 }
    play()
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      wrap.classList.toggle('koi-pause', !visible)
      visible ? play() : pause()
    })
    io.observe(wrap)
    const onVis = () => (document.hidden ? pause() : play())
    document.addEventListener('visibilitychange', onVis)

    return () => {
      vivant = false
      pause()
      ro.disconnect()
      io.disconnect()
      zone.removeEventListener('pointerdown', touche)
      document.removeEventListener('visibilitychange', onVis)
      texs.forEach(tex => gl.deleteTexture(tex))
      gl.deleteProgram(prog)
      gl.deleteBuffer(buf)
    }
  }, [])

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden" style={{ background: '#0F3F37' }} aria-hidden="true">
      <canvas ref={canvasRef} className={`absolute inset-0 w-full h-full ${fallback ? 'hidden' : ''}`} />
      {fallback ? (
        <img src={bassin} alt="" width="720" height="200" className="absolute right-0 bottom-0 max-w-none" />
      ) : (
        <>
          <img src={coin} alt="" width="150" height="110" className="koi-flotte-2 absolute max-w-none" style={{ left: -26, top: -26 }} />
          <img src={feuilles} alt="" width="230" height="200" className="koi-flotte absolute max-w-none" style={{ right: -46, bottom: -34 }} />
        </>
      )}
    </div>
  )
}
