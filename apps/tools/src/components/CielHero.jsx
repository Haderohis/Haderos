import { useEffect, useRef, useState } from 'react'
import { ETOILES, RAYONS, OMBRE_SOLEIL } from '../lib/cielTraces'
import arriere from '../assets/ciel/arriere.webp'
import devant from '../assets/ciel/devant.webp'
import banc from '../assets/ciel/banc.webp'
import planche from '../assets/ciel/planche.webp'

// Encart de l'accueil dans le thème « Ciel doré » : un ciel vivant en WebGL. Les volumes des nuages
// (planche.webp) glissent les uns sur les autres et ondulent, le banc du bas défile, les rayons du soleil
// s'allongent et tournent, les étoiles scintillent, une étoile filante passe de temps en temps.
// Toucher le ciel envoie une onde dans les nuages et une étoile filante.
// Scène de 720 × 210 points calée en bas à droite et jamais agrandie : le trait reste net partout.
// Mêmes économies que LiquidShader : 30 images/s, pause hors de l'écran, image fixe si animations réduites.

const ONDES = 4

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const FRAG = `#version 300 es
precision highp float;
out vec4 sortie;
uniform vec2 uRes;             // taille en points
uniform float uDpr, uTime;
uniform vec2 uLod;             // niveau de réduction de chaque texture (fixe : pas de couture au défilement)
uniform sampler2D uNuages;     // planche de 720 x 396 points
uniform sampler2D uTraits;     // étoiles (720 x 210) puis rayons (200 x 200), 720 x 410 points
uniform vec3 uOnde[${ONDES}];  // x, y, âge en secondes
uniform vec4 uFile;            // étoile filante : tête (x, y), direction
uniform float uFileForce;

const vec3 FOND = vec3(0.039, 0.086, 0.125);  // #0A1620
const vec3 OR = vec3(0.949, 0.753, 0.471);    // #F2C078
const vec2 SOLEIL = vec2(578.0, 96.0);

float hash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Ondulation lente des nuages, différente pour chaque groupe (k)
vec2 houle(vec2 q, float t, float k) {
  return vec2(
    sin(q.y * 0.050 + t * 0.62 + k * 1.7) + 0.7 * sin(q.x * 0.071 - t * 0.47 + k * 2.9),
    sin(q.x * 0.056 + t * 0.55 + k * 2.3) + 0.7 * sin(q.y * 0.079 + q.x * 0.03 + t * 0.71 + k));
}

vec2 ondes(vec2 q) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < ${ONDES}; i++) {
    float age = uOnde[i].z;
    if (age < 3.0) {
      vec2 d = q - uOnde[i].xy;
      float r = length(d), x = r - age * 95.0;
      g += d / max(r, 1.0) * sin(x * 0.075) * exp(-x * x * 0.0006) * exp(-age * 1.0) * 14.0 * smoothstep(0.0, 14.0, r);
    }
  }
  return g;
}

// Un groupe de nuages : coin de la planche, taille, point de la scène ramené à ce coin
vec4 nuage(vec2 coin, vec2 taille, vec2 l, float flou) {
  if (l.x < 0.5 || l.y < 0.5 || l.x > taille.x - 0.5 || l.y > taille.y - 0.5) return vec4(0.0);
  return textureLod(uNuages, (coin + l) / vec2(720.0, 396.0), uLod.x + flou);
}

// Pose un groupe sur le ciel, avec son ombre sur ce qu'il recouvre
void pose(inout vec3 col, vec2 coin, vec2 taille, vec2 l, float ombre) {
  vec4 c = nuage(coin, taille, l, 0.0);
  float o = c.a < 0.99 ? smoothstep(0.1, 1.0, nuage(coin, taille, l + vec2(1.0, 3.5), 3.6).a) : 0.0;
  col = mix(col, vec3(0.020, 0.055, 0.080), o * ombre);
  col = c.rgb + col * (1.0 - c.a);
}

// Banc du bas : deux copies aux bouts effilés se suivent, le défilement n'a pas de raccord
vec4 bancs(vec2 q, float defile, float y) {
  float x = mod(q.x + defile, 590.0);
  vec4 a = nuage(vec2(0.0), vec2(720.0, 92.0), vec2(x, q.y - y), 0.0);
  vec4 b = nuage(vec2(0.0), vec2(720.0, 92.0), vec2(x + 590.0, q.y - y), 0.0);
  return a + b * (1.0 - a.a);
}

void main() {
  float t = uTime;
  vec2 q = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr + vec2(720.0, 210.0) - uRes;
  vec3 col = FOND;
  vec2 onde = ondes(q);

  // Étoiles : chacune scintille à son rythme
  vec2 e = vec2(mod(q.x, 720.0), abs(q.y));
  if (e.y < 200.0) {
    float n = bruit(q * 0.055 + 40.0);
    float s = 0.5 + 0.5 * sin(t * (0.7 + 1.5 * n) + n * 40.0);
    float a = textureLod(uTraits, e / vec2(720.0, 410.0), uLod.y).a;
    col = mix(col, mix(OR, vec3(1.0, 0.93, 0.79), s * s * 0.7), a * (0.22 + 0.78 * s));
  }

  // Étoile filante : un trait effilé
  if (uFileForce > 0.0) {
    vec2 d = q - uFile.xy;
    float l = -dot(d, uFile.zw), w = abs(dot(d, vec2(-uFile.w, uFile.z)));
    float k = clamp(l / 78.0, 0.0, 1.0);
    float a = smoothstep(1.3 * (1.0 - k) + 0.35, 0.1, w) * step(0.0, l) * (1.0 - k) * (1.0 - k);
    a = max(a, smoothstep(2.2, 0.8, length(d)));
    col = mix(col, vec3(1.0, 0.90, 0.72), a * uFileForce);
  }

  // Soleil : les rayons tournent et s'allongent par vagues, le disque monte et descend un peu
  vec2 so = SOLEIL + vec2(0.0, 3.5 * sin(t * 0.32));
  vec2 d = q - so;
  float r = length(d);
  if (r < 112.0) {
    float an = atan(d.y, d.x);
    float vague = 0.5 + 0.30 * sin(an * 3.0 + t * 0.9) + 0.20 * sin(an * 7.0 - t * 1.4);
    float ech = 0.90 + 0.26 * vague;   // étire chaque faisceau
    float ro = t * 0.045, c = cos(ro), s = sin(ro);
    vec2 u = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
    u *= mix(1.0, 1.0 / ech, smoothstep(22.0, 40.0, r));
    if (max(abs(u.x), abs(u.y)) < 99.0) {
      float a = textureLod(uTraits, (u + vec2(100.0, 310.0)) / vec2(720.0, 410.0), uLod.y).a;
      col = mix(col, OR, a * (0.62 + 0.38 * vague));
    }
    // Disque et son ombre gravée en bas à gauche
    float disque = smoothstep(21.4, 20.6, r);
    float cr = smoothstep(-0.10, 0.75, dot(d, vec2(-0.62, 0.78)) / 21.0 - 0.28) * smoothstep(20.8, 19.8, r);
    float h = smoothstep(0.32, 0.12, abs(fract((an * 11.0) + r * 0.09) - 0.5)) * smoothstep(12.0, 17.5, r);
    vec3 or = mix(vec3(0.957, 0.761, 0.486), vec3(0.42, 0.267, 0.125), cr * h * 0.9);
    col = mix(col, or, disque);
  }

  // Petits nuages qui traversent le ciel, l'un derrière le grand, l'autre plus haut
  float large = max(uRes.x, 720.0);
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float x = 760.0 - mod(t * (7.5 + 4.0 * k) + 330.0 + 330.0 * k, large + 160.0);
    vec2 l = q + houle(q, t, 5.0 + k) * 1.4 + onde - vec2(x, 72.0 - 40.0 * k + 3.0 * sin(t * 0.4 + k * 2.0));
    vec4 c = nuage(vec2(256.0, 270.0), vec2(108.0, 48.0), l * (1.0 + 0.35 * k), 0.0);
    col = c.rgb + col * (1.0 - c.a);
  }

  // Grand nuage bleu, trois groupes de volumes
  vec2 a = q + onde - vec2(520.0, 40.0);
  vec2 g = vec2(212.0, 170.0);
  pose(col, vec2(0.0, 96.0), g, a + houle(q, t, 0.0) * 2.1 - vec2(5.5 * sin(t * 0.33), 3.5 * sin(t * 0.41 + 1.0)), 0.35);
  pose(col, vec2(216.0, 96.0), g, a + houle(q, t, 1.0) * 1.9 - vec2(6.5 * sin(t * 0.39 + 2.0), 3.0 * sin(t * 0.47 + 3.0)), 0.55);
  pose(col, vec2(432.0, 96.0), g, a + houle(q, t, 2.0) * 1.7 - vec2(7.0 * sin(t * 0.45 + 4.0), 2.0 * sin(t * 0.53)), 0.55);

  // Bancs du bas : le plus loin, sombre et lent, puis le plus proche
  vec4 b = bancs(q + houle(q, t, 3.0) * 1.3 + onde * 0.7, t * 5.0 + 300.0, 129.0);
  col = b.rgb * 0.62 + col * (1.0 - b.a);
  b = bancs(q + houle(q, t, 4.0) * 1.6 + onde * 0.7, t * 11.0, 139.0);
  col = b.rgb + col * (1.0 - b.a);

  // Nuages de sable au premier plan
  a = q + onde - vec2(626.0, 96.0);
  g = vec2(124.0, 122.0);
  pose(col, vec2(0.0, 270.0), g, a + houle(q, t, 6.0) * 1.8 - vec2(8.0 * sin(t * 0.50 + 1.0), 3.0 * sin(t * 0.43)), 0.5);
  pose(col, vec2(128.0, 270.0), g, a + houle(q, t, 7.0) * 1.6 - vec2(9.0 * sin(t * 0.58 + 3.0), 2.0 * sin(t * 0.61 + 1.0)), 0.5);

  sortie = vec4(col, 1.0);
}
`

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s
  console.warn('CielHero:', gl.getShaderInfoLog(s))
  return null
}

// Étoiles et rayons (tracés vectoriels) dessinés une fois pour le shader
function dessineTraits(ech) {
  const c = document.createElement('canvas')
  c.width = 720 * ech
  c.height = 410 * ech
  const x = c.getContext('2d')
  x.scale(ech, ech)
  x.fillStyle = '#fff'
  x.fill(new Path2D(ETOILES))
  x.translate(0, 210)
  x.fill(new Path2D(RAYONS))
  return c
}

// Étoile filante : une toutes les 7 secondes environ, ou depuis le doigt
const DUREE = 1.1
function filante(t, lancee) {
  const n = Math.floor(t / 7), age = t - n * 7 - 1.5
  const h = (k) => { const s = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s) }
  const auto = { x: 390 + 190 * h(1), y: 4 + 26 * h(2), a: 2.62 + 0.3 * h(3), age }
  const f = t - lancee.t < DUREE ? { ...lancee, age: t - lancee.t } : auto
  if (f.age < 0 || f.age > DUREE) return [0, 0, 1, 0, 0]
  const k = f.age / DUREE, d = 210 * (1 - (1 - k) * (1 - k))
  return [f.x + Math.cos(f.a) * d, f.y + Math.sin(f.a) * d, Math.cos(f.a), Math.sin(f.a), Math.min(1, k * 6) * (1 - k * k)]
}

export default function CielHero() {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [vivant, setVivant] = useState(false) // faux = image fixe (chargement, pas de WebGL, animations réduites)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }) // webgl2 : textures réduites de taille libre
    if (!gl) return
    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(['uRes', 'uDpr', 'uTime', 'uLod', 'uNuages', 'uTraits', 'uOnde', 'uFile', 'uFileForce'].map(n => [n, gl.getUniformLocation(prog, n)]))
    gl.uniform1i(u.uNuages, 0)
    gl.uniform1i(u.uTraits, 1)

    const textures = []
    const texture = (unite, source) => {
      const tex = gl.createTexture()
      textures.push(tex)
      gl.activeTexture(gl.TEXTURE0 + unite)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    const echTraits = Math.min(3, dpr * 1.25)
    const reduction = (ech) => Math.max(0, Math.log2(ech / dpr) - 0.35)
    gl.uniform2f(u.uLod, reduction(3), reduction(echTraits))
    const ondes = Array.from({ length: ONDES }, () => ({ x: 0, y: 0, t: -99 }))
    let lancee = { x: 0, y: 0, a: 0, t: -99 }
    const debut = performance.now()
    const temps = () => (performance.now() - debut) / 1000
    let W = 1, H = 1
    let pret = false

    const draw = () => {
      if (!pret) return
      const t = temps()
      const f = filante(t, lancee)
      gl.uniform1f(u.uTime, t)
      gl.uniform3fv(u.uOnde, ondes.flatMap(o => [o.x, o.y, t - o.t]))
      gl.uniform4f(u.uFile, f[0], f[1], f[2], f[3])
      gl.uniform1f(u.uFileForce, f[4])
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

    // Toucher le ciel : une onde écarte les nuages, une étoile filante part du doigt
    const zone = wrap.parentElement
    let suivant = 0
    const touche = (e) => {
      const b = wrap.getBoundingClientRect()
      const x = e.clientX - b.left + 720 - W, y = e.clientY - b.top + 210 - H, t = temps()
      ondes[suivant++ % ONDES] = { x, y, t }
      const pente = y > 60 ? 0.5 : -0.2 // vers le haut, sauf tout en haut
      lancee = { x, y, a: x > 720 - W / 2 ? Math.PI + pente : -pente, t }
    }
    zone.addEventListener('pointerdown', touche)

    let raf = 0
    let timer = 0
    let visible = true
    const loop = () => {
      draw()
      raf = 0
      timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(loop) }, 24)
    }
    const play = () => { if (!raf && !timer && pret && visible && !document.hidden) raf = requestAnimationFrame(loop) }
    const pause = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; timer = 0 }

    let monte = true
    const img = new Image()
    img.onload = () => {
      if (!monte) return
      texture(0, img)
      texture(1, dessineTraits(echTraits))
      pret = true
      draw()
      setVivant(true)
      play()
    }
    img.src = planche

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      visible ? play() : pause()
    })
    io.observe(wrap)
    const onVis = () => (document.hidden ? pause() : play())
    document.addEventListener('visibilitychange', onVis)
    const perdu = () => { pret = false; pause(); setVivant(false) }
    canvas.addEventListener('webglcontextlost', perdu)

    return () => {
      monte = false
      pause()
      ro.disconnect()
      io.disconnect()
      zone.removeEventListener('pointerdown', touche)
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('webglcontextlost', perdu)
      textures.forEach(x => gl.deleteTexture(x))
      gl.deleteProgram(prog)
      gl.deleteBuffer(buf)
    }
  }, [])

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden bg-base" aria-hidden="true">
      {!vivant && (
        <div className="absolute right-0 bottom-0 w-[720px] h-[210px]">
          <svg className="absolute inset-0" width="720" height="210" viewBox="0 0 720 210" fill="#F2C078"><path d={ETOILES} /></svg>
          <svg className="absolute" style={{ left: 478, top: -4 }} width="200" height="200" viewBox="0 0 200 200">
            <path d={RAYONS} fill="#F2C078" />
            <circle cx="100" cy="100" r="21" fill="#F4C27C" />
            <path d={OMBRE_SOLEIL} fill="none" stroke="#6B4420" strokeWidth=".55" />
          </svg>
          <img src={arriere} alt="" width="212" height="170" className="absolute max-w-none" style={{ right: -12, bottom: 0 }} />
          <img src={banc} alt="" width="720" height="92" className="absolute max-w-none" style={{ right: 0, bottom: -18 }} />
          <img src={devant} alt="" width="124" height="122" className="absolute max-w-none" style={{ right: -30, bottom: -8 }} />
        </div>
      )}
      <canvas ref={canvasRef} className={`absolute inset-0 w-full h-full transition-opacity duration-500 ${vivant ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  )
}
