import { useEffect, useRef, useState } from 'react'
import { geoOrthographic, geoPath, geoGraticule10, geoContains, geoCentroid, geoBounds } from 'd3-geo'
import { feature } from 'topojson-client'
import { numericToAlpha2 } from '../lib/travel'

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

const MIN_ZOOM = 0.9
const MAX_ZOOM = 8
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Globe({ colors = {}, selected = null, focus = null, onPick, height = 300, autoSpin = true }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const [world, setWorld] = useState(null)
  // État mutable (pas de rendu React à chaque image)
  const s = useRef({ rot: [-10, -25, 0], zoom: 1, vel: [0, 0], pointers: new Map(), pinch: null, lastInput: 0, anim: null, dirty: true, w: 0, h: 0 })
  const props = useRef({})
  props.current = { colors, selected, onPick, autoSpin }

  useEffect(() => { let on = true; loadWorld().then(w => on && setWorld(w)); return () => { on = false } }, [])

  // Redessine quand les couleurs / la sélection changent
  useEffect(() => { s.current.dirty = true }, [colors, selected, world])

  // Pivote vers les pays « focus »
  const focusKey = (focus ?? []).join(',')
  useEffect(() => {
    if (!world || !focusKey) return
    const feats = world.filter(f => focus.includes(f.code))
    if (!feats.length) return
    const fc = { type: 'FeatureCollection', features: feats }
    const [lon, lat] = geoCentroid(fc)
    const [[x0, y0], [x1, y1]] = geoBounds(fc)
    const span = Math.max(Math.abs(((x1 - x0) + 360) % 360) || 1, Math.abs(y1 - y0), 6)
    flyTo([-lon, -lat], clamp(110 / span, 1, 5))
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
    const graticule = geoGraticule10()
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
    const rgb = (a) => `rgb(${dark} / ${a})`

    const draw = () => {
      const { w, h } = st
      const r = Math.min(w, h) * 0.42 * st.zoom
      projection.scale(r).translate([w / 2, h / 2]).rotate(st.rot)
      ctx.clearRect(0, 0, w, h)

      // halo
      const halo = ctx.createRadialGradient(w / 2, h / 2, r * 0.9, w / 2, h / 2, r * 1.18)
      halo.addColorStop(0, 'rgba(127,212,240,0.22)'); halo.addColorStop(1, 'rgba(127,212,240,0)')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(w / 2, h / 2, r * 1.18, 0, Math.PI * 2); ctx.fill()

      // océan
      const sea = ctx.createRadialGradient(w / 2 - r * 0.35, h / 2 - r * 0.4, r * 0.1, w / 2, h / 2, r)
      sea.addColorStop(0, rgb(0.10)); sea.addColorStop(1, rgb(0.03))
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill()

      ctx.beginPath(); path(graticule); ctx.strokeStyle = rgb(0.06); ctx.lineWidth = 0.6; ctx.stroke()

      const { colors: cols, selected: sel } = props.current
      for (const f of world) {
        const c = f.code && cols[f.code]
        ctx.beginPath(); path(f)
        ctx.fillStyle = c ? c : rgb(0.16)
        ctx.fill()
        ctx.strokeStyle = c ? 'rgba(0,0,0,0.35)' : rgb(0.22)
        ctx.lineWidth = 0.5
        ctx.stroke()
      }
      if (sel) {
        const f = world.find(x => x.code === sel)
        if (f) { ctx.beginPath(); path(f); ctx.strokeStyle = rgb(0.95); ctx.lineWidth = 1.6; ctx.stroke() }
      }

      // reflet
      const shine = ctx.createRadialGradient(w / 2 - r * 0.45, h / 2 - r * 0.5, 0, w / 2 - r * 0.45, h / 2 - r * 0.5, r * 1.1)
      shine.addColorStop(0, 'rgba(255,255,255,0.10)'); shine.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = shine; ctx.fill()
      ctx.strokeStyle = rgb(0.18); ctx.lineWidth = 1; ctx.stroke()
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
    const onWheel = (e) => {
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
      <canvas ref={canvasRef} className="block" style={{ touchAction: 'none', cursor: 'grab' }} aria-label="Globe des voyages" role="img" />
      <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
        {[['+', 1.6, 'Zoomer'], ['−', 1 / 1.6, 'Dézoomer']].map(([l, f, a]) => (
          <button key={l} onClick={() => zoomBy(f)} aria-label={a} style={{ minWidth: 0, minHeight: 0 }}
            className="w-9 h-9 rounded-full bg-elevated/90 backdrop-blur border border-line text-dark text-[18px] leading-none flex items-center justify-center">{l}</button>
        ))}
      </div>
    </div>
  )
}
