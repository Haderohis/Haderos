import { useEffect, useState } from 'react'

// Icônes des champions TFT via Data Dragon (données statiques officielles de Riot, sans clé).
// tft-champion.json → { id: 'TFT16_Jinx', image: { icon | full } } ; image = cdn/<version>/img/tft-champion/<fichier>.
// Mis en cache 1 jour dans localStorage. Un champion d'un ancien set absent du fichier → initiales.
const KEY = 'tft_champions_v1'
const DAY = 86400000
let memo = null
let pending = null

async function loadChampions() {
  if (memo) return memo
  try {
    const cached = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (cached && Date.now() - cached.at < DAY) return (memo = cached)
  } catch { /* cache illisible */ }
  if (!pending) {
    pending = (async () => {
      const versions = await fetch('https://ddragon.leagueoflegends.com/api/versions.json').then(r => r.json())
      const ver = versions[0]
      const data = await fetch(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/tft-champion.json`).then(r => r.json())
      const map = {}
      for (const c of Object.values(data.data ?? {})) {
        const file = c.image?.icon ?? c.image?.full
        if (c.id && file) map[c.id.toLowerCase()] = { name: c.name, url: `https://ddragon.leagueoflegends.com/cdn/${ver}/img/${c.image.group ?? 'tft-champion'}/${file}` }
      }
      const out = { at: Date.now(), map }
      try { localStorage.setItem(KEY, JSON.stringify(out)) } catch { /* quota */ }
      return (memo = out)
    })().catch(() => (memo = { at: Date.now(), map: {} }))
  }
  return pending
}

export function useChampions(enabled = true) {
  const [map, setMap] = useState(memo?.map ?? {})
  useEffect(() => {
    if (!enabled) return
    let alive = true
    loadChampions().then(r => { if (alive) setMap(r.map) })
    return () => { alive = false }
  }, [enabled])
  return map
}

// « TFT16_KaiSa » → « Kai'Sa » approximatif pour l'affichage sans données
export function champName(id, map) {
  const hit = map?.[String(id).toLowerCase()]
  if (hit?.name) return hit.name
  return String(id).replace(/^(TFT\d+[a-z]?_|TFTSet\d+_)/i, '').replace(/([a-z])([A-Z])/g, '$1 $2')
}
