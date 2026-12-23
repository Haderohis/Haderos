import { teinte } from './palette'
// Types de moments de la Timeline (couleurs partagées avec le Calendrier)
export const KINDS = [
  { key: 'film', label: 'Film', color: teinte('#F0508C') },
  { key: 'serie', label: 'Série', color: teinte('#A35BF5') },
  { key: 'activite', label: 'Activité', color: teinte('#2EC4B6') },
  { key: 'jeu', label: 'Jeu vidéo', color: teinte('#FF6B3D') },
  { key: 'livre', label: 'Livre', color: teinte('#3DBE5C') },
]

// Fusion Calendrier / Timeline : un événement du calendrier passé devient une activité.
// Clé pour savoir si une activité a déjà été créée depuis cet événement (même titre + même date).
export function momentKey(title, date) {
  return `${String(title ?? '').trim().toLowerCase()}|${date}`
}

// Passé = la journée de fin (ou l'unique journée) est avant aujourd'hui
export function isPastEvent(e, today) {
  return (e.end_date ?? e.event_date) < today
}
