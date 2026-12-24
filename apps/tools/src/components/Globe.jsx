import { useEffect, useRef, useState } from 'react'
import { geoOrthographic, geoEquirectangular, geoPath, geoContains, geoCentroid, geoBounds } from 'd3-geo'
import { feature } from 'topojson-client'
import { numericToAlpha2 } from '../lib/travel'
import { AURORE, CIEL, KOI, teinte } from '../lib/palette'

// Globe 3D (projection orthographique sur un canvas) : glisser = tourner, pincer / molette / boutons = zoomer,
// toucher un pays = onPick(code ISO alpha-2). colors : { FR: '#FF8A4C', … } colore les pays.
// focus : liste de codes → le globe pivote et zoome sur ces pays.

let worldPromise = null
function loadWorld() {
  worldPromise ??= import('world-atlas/countries-110m.json').then(m => {
    const topo = m.default ?? m
    return feature(topo, topo.objects.countries).features.map(f => ({
      ...f,
      code: numericToAlpha2(f.id) ?? (f.properties?.name === 'Kosovo' ? 'XK' : null),
    }))
  })
  return worldPromise
}

// Continents en points (style Kaizen) : on dessine les terres sur une petite carte équirectangulaire
// hors écran, puis on garde les points d'une grille régulière sur la sphère qui tombent sur une terre.
let dotsCache = null
function landDots(world) {
  if (dotsCache) return dotsCache
  const W = 720, H = 360
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2])
  ctx.fillStyle = '#fff'; ctx.beginPath(); geoPath(proj, ctx)({ type: 'FeatureCollection', features: world }); ctx.fill()
  const px = ctx.getImageData(0, 0, W, H).data
  const out = []
  const STEP = 1.35
  for (let lat = -84; lat <= 84; lat += STEP) {
    const r = Math.cos(lat * Math.PI / 180)
    const dl = STEP / Math.max(r, 0.08)
    for (let lon = -180; lon < 180; lon += dl) {
      const x = Math.floor((lon + 180) / 360 * W), y = Math.floor((90 - lat) / 180 * H)
      if (px[(y * W + x) * 4] > 128) {
        const φ = lat * Math.PI / 180, λ = lon * Math.PI / 180
        out.push([Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ), lon, lat])
      }
    }
  }
  dotsCache = new Float32Array(out.flat())
  return dotsCache
}

// Bords haut/bas en fondu quand on zoome (le globe dépasse du cadre)
const FADE = 'linear-gradient(to bottom, transparent, #000 9%, #000 91%, transparent)'
const AURORA = AURORE
const THEMES_SOMBRES = ['kaizen', 'ciel', 'koi']
const MIN_ZOOM = 0.9
const MAX_ZOOM = 8
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Globe({ colors = {}, selected = null, focus = null, routes = [], points = [], onPick, height = 300, autoSpin = true }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [world, setWorld] = useState(null)
  // État mutable (pas de rendu React à chaque image)
  const s = useRef({ rot: [-10, -25, 0], zoom: 1, vel: [0, 0], pointers: new Map(), pinch: null, lastInput: 0, anim: null, dirty: true, w: 0, h: 0 })
  const props = useRef({})
  props.current = { colors, selected, onPick, autoSpin, routes, points }

  useEffect(() => { let on = true; loadWorld().then(w => on && setWorld(w)); return () => { on = false } }, [])

  // Redessine quand les couleurs / la sélection changent
  useEffect(() => { s.current.dirty = true }, [colors, selected, world, routes, points])

  // Pivote vers les pays « focus »
  // (les trajets tracés comptent aussi : Paris → Lisbonne montre Paris et le Portugal)
  const focusKey = (focus ?? []).join(',') + '|' + routes.flat(2).join(',') + '|' + points.flat().join(',')
  useEffect(() => {
    if (!world || (!focus?.length && !routes.length && !points.length)) return
    const feats = world.filter(f => (focus ?? []).includes(f.code))
    const geo = []
    if (routes.length) geo.push({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: routes } })
    if (points.length) geo.push({ type: 'Feature', geometry: { type: 'MultiPoint', coordinates: points } })
    feats.push(...geo)
    if (!feats.length) return
    const fc = { type: 'FeatureCollection', features: feats }
    const [lon, lat] = geoCentroid(fc)
    const [[x0, y0], [x1, y1]] = geoBounds(fc)
    const span = Math.max(Math.abs(((x1 - x0) + 360) % 360) || 1, Math.abs(y1 - y0), 6)
    // sans pays à montrer (un jour précis), on peut zoomer plus près sur ses trajets
    flyTo([-lon, -lat], clamp(70 / span, 1, focus?.length ? 3.2 : 5))
  }, [world, focusKey]) // eslint-disable-line react-hooks/exhaustive-deps

  function flyTo(rot, zoom) {
    const st = s.current
    const from = { rot: [...st.rot], zoom: st.zoom }
    // chemin le plus court en longitude
    let dl = rot[0] - from.rot[0]; dl = ((dl + 540) % 360) - 180
    st.anim = { from, to: { rot: [from.rot[0] + dl, rot[1]], zoom }, t0: performance.now(), dur: reduceMotion() ? 1 : 900 }
    st.vel = [0, 0]
    st.lastInput = performance.now()
  }

  // Boucle de rendu (seulement quand le globe est visible)
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || !world) return
    const ctx = canvas.getContext('2d')
    const st = s.current
    const projection = geoOrthographic().clipAngle(90).precision(0.6)
    const path = geoPath(projection, ctx)
    let raf = 0, visible = true

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = wrap.clientWidth, h = wrap.clientHeight
      st.w = w; st.h = h
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      st.dirty = true
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(wrap)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop() }, { threshold: 0 })
    io.observe(wrap)

    const css = getComputedStyle(document.documentElement)
    const dark = (css.getPropertyValue('--color-dark') || '255 255 255').trim()
    const isKaizen = THEMES_SOMBRES.includes(document.documentElement.getAttribute('data-theme') ?? 'kaizen')
    const rgb = (a) => `rgb(${dark} / ${a})`
    const dots = landDots(world)
    const N = dots.length / 5

    const auroraGrad = (x0, y0, x1, y1, alpha = 1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1)
      AURORA.forEach((c, i) => g.addColorStop(i / (AURORA.length - 1), alpha < 1 ? c + Math.round(alpha * 255).toString(16).padStart(2, '0') : c))
      return g
    }

    const draw = () => {
      const { w, h } = st
      const cx = w / 2, cy = h / 2
      const r = Math.min(w, h) * 0.42 * st.zoom
      projection.scale(r).translate([cx, cy]).rotate(st.rot)
      ctx.clearRect(0, 0, w, h)

      // Halo aurore autour du globe (bleu en haut à gauche → orange en bas à droite)
      ctx.save()
      ctx.globalAlpha = 0.55
      const halo = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.22)
      halo.addColorStop(0, `rgba(183,169,247,${CIEL || KOI ? 0 : 0.35})`); halo.addColorStop(1, 'rgba(183,169,247,0)')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2); ctx.fill()
      ctx.restore()

      // Sphère : noir profond, légèrement plus clair vers la lumière
      const sea = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r)
      if (isKaizen) { sea.addColorStop(0, teinte('#1A1A1E')); sea.addColorStop(0.65, teinte('#0B0B0D')); sea.addColorStop(1, teinte('#050506')) }
      else { sea.addColorStop(0, rgb(0.07)); sea.addColorStop(1, rgb(0.02)) }
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = sea; ctx.fill()

      // Continents en points (face visible seulement, plus petits et plus pâles vers le bord)
      const [λ0, φ0] = [-st.rot[0] * Math.PI / 180, -st.rot[1] * Math.PI / 180]
      const vx = Math.cos(φ0) * Math.cos(λ0), vy = Math.cos(φ0) * Math.sin(λ0), vz = Math.sin(φ0)
      const ds = clamp(r / 160, 0.7, 1.8)
      const { colors: cols, selected: sel } = props.current
      ctx.fillStyle = rgb(isKaizen ? 0.42 : 0.38)
      for (let i = 0; i < N; i++) {
        const o = i * 5
        const d = dots[o] * vx + dots[o + 1] * vy + dots[o + 2] * vz
        if (d < 0.04) continue
        const p = projection([dots[o + 3], dots[o + 4]])
        if (!p || p[0] < -4 || p[1] < -4 || p[0] > w + 4 || p[1] > h + 4) continue
        const sz = ds * (0.45 + 0.55 * d)
        ctx.globalAlpha = 0.25 + 0.75 * d
        ctx.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz)
      }
      ctx.globalAlpha = 1

      // Pays des voyages : remplis (dégradé aurore pour « aurora »), avec un léger halo
      for (const f of world) {
        const c = f.code && cols[f.code]
        if (!c) continue
        ctx.beginPath(); path(f)
        let fill = c
        if (c === 'aurora') {
          // dégradé complet sur chaque pays (bleu → orange en diagonale)
          const [[x0, y0], [x1, y1]] = path.bounds(f)
          fill = isFinite(x0) ? auroraGrad(x0, y0, x1, y1) : AURORA[1]
        }
        ctx.save()
        ctx.shadowColor = c === 'aurora' ? teinte('rgba(183,169,247,0.8)') : c
        ctx.shadowBlur = 14
        ctx.globalAlpha = 0.9
        ctx.fillStyle = fill; ctx.fill()
        ctx.restore()
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.6; ctx.stroke()
      }
      // Pays touché : liseré blanc
      if (sel) {
        const f = world.find(x => x.code === sel)
        if (f) { ctx.beginPath(); path(f); ctx.strokeStyle = rgb(0.95); ctx.lineWidth = 1.8; ctx.stroke() }
      }
      // De près, les frontières des autres pays apparaissent
      if (st.zoom > 1.8) {
        ctx.globalAlpha = clamp((st.zoom - 1.8) / 1.5, 0, 1)
        ctx.beginPath(); for (const f of world) if (!(f.code && cols[f.code])) path(f)
        ctx.fillStyle = rgb(0.04); ctx.fill()
        ctx.strokeStyle = rgb(0.18); ctx.lineWidth = 0.5; ctx.stroke()
        ctx.globalAlpha = 1
      }

      // Déplacements : arcs en pointillé (grand cercle) du départ à l'arrivée, avec un point à chaque bout
      const rts = props.current.routes
      if (rts?.length) {
        ctx.save()
        ctx.setLineDash([3, 4]); ctx.lineCap = 'round'
        ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        ctx.shadowColor = teinte('rgba(127,212,240,0.9)'); ctx.shadowBlur = 6
        ctx.beginPath(); path({ type: 'MultiLineString', coordinates: rts }); ctx.stroke()
        ctx.setLineDash([]); ctx.shadowBlur = 0
        const seen = new Set()
        for (const pt of rts.flat()) {
          const key = pt.join(',')
          if (seen.has(key)) continue
          seen.add(key)
          const λ = pt[0] * Math.PI / 180, φ = pt[1] * Math.PI / 180
          if (Math.cos(φ) * Math.cos(λ) * vx + Math.cos(φ) * Math.sin(λ) * vy + Math.sin(φ) * vz < 0.02) continue
          const p = projection(pt)
          if (!p) continue
          ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = teinte('#0B0B0D'); ctx.fill()
          ctx.lineWidth = 1.6; ctx.strokeStyle = AURORE[0]; ctx.stroke()
        }
        ctx.restore()
      }
      // Activités du jour : points turquoise
      for (const pt of props.current.points ?? []) {
        const λ = pt[0] * Math.PI / 180, φ = pt[1] * Math.PI / 180
        if (Math.cos(φ) * Math.cos(λ) * vx + Math.cos(φ) * Math.sin(λ) * vy + Math.sin(φ) * vz < 0.02) continue
        const p = projection(pt)
        if (!p) continue
        ctx.save(); ctx.shadowColor = teinte('#2EC4B6'); ctx.shadowBlur = 8
        ctx.beginPath(); ctx.arc(p[0], p[1], 3.6, 0, Math.PI * 2); ctx.fillStyle = teinte('#2EC4B6'); ctx.fill(); ctx.restore()
      }

      // Reflet + contour en dégradé aurore
      const shine = ctx.createRadialGradient(cx - r * 0.5, cy - r * 0.55, 0, cx - r * 0.5, cy - r * 0.55, r * 1.1)
      shine.addColorStop(0, 'rgba(255,255,255,0.07)'); shine.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = shine; ctx.fill()
      ctx.lineWidth = 1.2; ctx.strokeStyle = auroraGrad(cx - r, cy - r, cx + r, cy + r, 0.7); ctx.stroke()
    }

    const loop = () => {
      cancelAnimationFrame(raf)
      if (!visible) return
      const now = performance.now()
      if (st.anim) {
        const { from, to, t0, dur } = st.anim
        const t = clamp((now - t0) / dur, 0, 1)
        const e = 1 - Math.pow(1 - t, 3)
        st.rot = [from.rot[0] + (to.rot[0] - from.rot[0]) * e, from.rot[1] + (to.rot[1] - from.rot[1]) * e, 0]
        st.zoom = from.zoom + (to.zoom - from.zoom) * e
        st.dirty = true
        if (t >= 1) st.anim = null
      } else if (!st.pointers.size) {
        if (Math.abs(st.vel[0]) > 0.01 || Math.abs(st.vel[1]) > 0.01) {
          st.rot = [st.rot[0] + st.vel[0], clamp(st.rot[1] + st.vel[1], -85, 85), 0]
          st.vel = [st.vel[0] * 0.94, st.vel[1] * 0.94]
          st.dirty = true
        } else if (props.current.autoSpin && !reduceMotion() && now - st.lastInput > 4000 && st.zoom < 1.6) {
          st.rot = [st.rot[0] + 0.08, st.rot[1], 0]
          st.dirty = true
        }
      }
      if (st.dirty) { st.dirty = false; draw() }
      raf = requestAnimationFrame(loop)
    }
    loop()

    // ── Gestes ──
    const pos = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
    let down = null
    const onDown = (e) => {
      canvas.setPointerCapture?.(e.pointerId)
      st.pointers.set(e.pointerId, pos(e))
      st.anim = null; st.vel = [0, 0]; st.lastInput = performance.now()
      if (st.pointers.size === 1) down = { p: pos(e), t: performance.now(), moved: false }
      if (st.pointers.size === 2) {
        const [a, b] = [...st.pointers.values()]
        st.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: st.zoom }
        if (down) down.moved = true
      }
    }
    const onMove = (e) => {
      if (!st.pointers.has(e.pointerId)) return
      const prev = st.pointers.get(e.pointerId)
      const p = pos(e)
      st.pointers.set(e.pointerId, p)
      st.lastInput = performance.now()
      if (st.pointers.size >= 2 && st.pinch) {
        const [a, b] = [...st.pointers.values()]
        const d = Math.hypot(a[0] - b[0], a[1] - b[1])
        st.zoom = clamp(st.pinch.zoom * d / st.pinch.d, MIN_ZOOM, MAX_ZOOM)
        st.dirty = true
        return
      }
      const dx = p[0] - prev[0], dy = p[1] - prev[1]
      if (down && Math.hypot(p[0] - down.p[0], p[1] - down.p[1]) > 6) down.moved = true
      const k = 0.35 / st.zoom
      st.rot = [st.rot[0] + dx * k, clamp(st.rot[1] - dy * k, -85, 85), 0]
      st.vel = [dx * k, -dy * k]
      st.dirty = true
    }
    const onUp = (e) => {
      st.pointers.delete(e.pointerId)
      if (st.pointers.size < 2) st.pinch = null
      if (!st.pointers.size && down) {
        if (!down.moved && performance.now() - down.t < 500) {
          st.vel = [0, 0]
          const ll = projection.invert(pos(e))
          const hit = ll && world.find(f => f.code && geoContains(f, ll))
          props.current.onPick?.(hit?.code ?? null)
        }
        down = null
      }
    }
    // La molette seule fait défiler la page (le globe prend la moitié de l'écran sur PC) ; Ctrl + molette ou pincement du pavé tactile = zoom
    const onWheel = (e) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      st.anim = null; st.lastInput = performance.now()
      st.zoom = clamp(st.zoom * Math.exp(-e.deltaY * 0.0015), MIN_ZOOM, MAX_ZOOM)
      st.dirty = true
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [world])

  const zoomBy = (f) => {
    const st = s.current
    flyTo([st.rot[0], st.rot[1]], clamp(st.zoom * f, MIN_ZOOM, MAX_ZOOM))
    st.anim.dur = 250
  }

  return (
    <div ref={wrapRef} className="relative w-full select-none" style={{ height }} data-no-animate>
      {!world && <div className="absolute inset-0 flex items-center justify-center"><div className="w-1/2 aspect-square rounded-full bg-soft animate-pulse" /></div>}
      <canvas ref={canvasRef} className="block" style={{ touchAction: 'none', cursor: 'grab', maskImage: FADE, WebkitMaskImage: FADE }} aria-label="Globe des voyages" role="img" />
      <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
        {[['+', 1.6, 'Zoomer'], ['−', 1 / 1.6, 'Dézoomer']].map(([l, f, a]) => (
          <button key={l} onClick={() => zoomBy(f)} aria-label={a} style={{ minWidth: 0, minHeight: 0 }}
            className="w-9 h-9 rounded-full bg-black/40 backdrop-blur border border-line-strong text-dark text-[18px] leading-none flex items-center justify-center">{l}</button>
        ))}
      </div>
    </div>
  )
}
