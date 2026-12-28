// Visuels des agents et des cartes Valorant (© Riot Games), pris sur valorant-api.com et réduits en WebP :
// agent-<id> (buste), face-<id> (visage), map-<id>. Nouvel agent ou nouvelle carte : ajouter les fichiers, et sa couleur ci-dessous.
const files = import.meta.glob('../assets/valorant/*.webp', { eager: true, query: '?url', import: 'default' })
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const url = (kind, name) => files[`../assets/valorant/${kind}-${slug(name)}.webp`]

export const agentImage = (name) => url('agent', name)
export const faceImage = (name) => url('face', name)
export const mapImage = (name) => url('map', name)

const COLORS = {
  Brimstone: '#C8622E', Cypher: '#8FA9D6', Deadlock: '#7F93E8', Fade: '#5B7FD0', Gekko: '#9BD63C', 'KAY/O': '#6C7BFF',
  Killjoy: '#F2C933', Raze: '#F07A3A', Sova: '#4F8BE8', Viper: '#35C46A',
}
export const agentColor = (name) => COLORS[name] ?? '#8A8A93'
