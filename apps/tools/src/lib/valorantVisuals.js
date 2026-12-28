// Visuels des agents et des cartes Valorant (© Riot Games), pris sur valorant-api.com et réduits en WebP :
// agent-<id> (buste ; tous les agents, face-<id> seulement ceux des line-ups), face-<id> (visage), map-<id>, mini-<id> (map-<id> recadrée au centre, 160 px, pour les ronds des parties), top-<id> (vue de dessus). Nouvel agent ou nouvelle carte : ajouter les fichiers, et sa couleur ci-dessous.
const files = import.meta.glob('../assets/valorant/*.webp', { eager: true, query: '?url', import: 'default' })
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const url = (kind, name) => files[`../assets/valorant/${kind}-${slug(name)}.webp`]

export const agentImage = (name) => url('agent', name)
export const faceImage = (name) => url('face', name)
export const mapImage = (name) => url('map', name)
export const miniMapImage = (name) => url('mini', name)
export const topImage = (name) => url('top', name)

const COLORS = {
  Brimstone: '#C8622E', Cypher: '#8FA9D6', Deadlock: '#7F93E8', Fade: '#5B7FD0', Gekko: '#9BD63C', 'KAY/O': '#6C7BFF',
  Killjoy: '#F2C933', Raze: '#F07A3A', Sova: '#4F8BE8', Viper: '#35C46A', Vyse: '#8B5CF6', Clove: '#F27BC0', Veto: '#2FA9C9', Miks: '#4FD6A8', Tejo: '#E0A63A', Omen: '#6A5FD0',
}
export const agentColor = (name) => COLORS[name] ?? '#8A8A93'

// Couleur du texte posé sur la couleur d'un agent (le plus lisible des deux)
export const onAgentColor = (name) => {
  const [r, g, b] = agentColor(name).match(/\w\w/g).map(h => parseInt(h, 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 125 ? '#14141a' : '#ffffff'
}
