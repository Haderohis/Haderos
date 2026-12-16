// Questions du « Grand Sondage ».
// SAMPLE_QUESTIONS : quelques questions d'exemple écrites pour l'app (chiffres inventés, pour tester).
// surveyBank.txt : banque de ~100 questions originales écrites pour l'app (même format texte), ajoutée aux exemples.
// Les vraies questions de l'utilisateur sont importées par texte collé (parseQuestions) et gardées sur l'appareil.

import BANK from './surveyBank.txt?raw'

const BASE_QUESTIONS = [
  { q: 'Une chose qu’on emporte toujours à la plage', answers: [
    { text: 'Serviette', points: 34 }, { text: 'Crème solaire', points: 26, alias: ['creme', 'solaire', 'protection'] },
    { text: 'Maillot de bain', points: 14, alias: ['maillot'] }, { text: 'Lunettes de soleil', points: 11, alias: ['lunettes'] },
    { text: 'Parasol', points: 8 }, { text: 'Livre', points: 4 },
  ] },
  { q: 'Un objet qu’on perd tout le temps', answers: [
    { text: 'Clés', points: 41, alias: ['cle', 'clef', 'clefs'] }, { text: 'Téléphone', points: 19, alias: ['portable', 'telephone'] },
    { text: 'Télécommande', points: 15 }, { text: 'Lunettes', points: 11 }, { text: 'Chaussettes', points: 7, alias: ['chaussette'] },
    { text: 'Briquet', points: 4 },
  ] },
  { q: 'Une raison d’arriver en retard au travail', answers: [
    { text: 'Embouteillages', points: 33, alias: ['bouchons', 'trafic', 'circulation'] }, { text: 'Réveil qui n’a pas sonné', points: 24, alias: ['reveil', 'panne de reveil'] },
    { text: 'Transports en grève', points: 18, alias: ['greve', 'train', 'metro', 'bus'] }, { text: 'Enfants', points: 12, alias: ['ecole'] },
    { text: 'Météo', points: 8, alias: ['neige', 'pluie'] },
  ] },
  { q: 'Un animal qu’on voit à la ferme', answers: [
    { text: 'Vache', points: 35 }, { text: 'Poule', points: 22, alias: ['coq', 'poulet'] }, { text: 'Cochon', points: 17, alias: ['porc'] },
    { text: 'Mouton', points: 12, alias: ['brebis'] }, { text: 'Cheval', points: 8 }, { text: 'Chèvre', points: 4 },
  ] },
  { q: 'Une chose qu’on fait le dimanche', answers: [
    { text: 'Dormir', points: 30, alias: ['grasse matinee', 'sieste'] }, { text: 'Repas en famille', points: 22, alias: ['famille', 'dejeuner'] },
    { text: 'Se promener', points: 16, alias: ['promenade', 'balade'] }, { text: 'Regarder une série', points: 14, alias: ['serie', 'film', 'tele'] },
    { text: 'Sport', points: 10 }, { text: 'Ménage', points: 5 },
  ] },
  { q: 'Un métier qu’on rêvait de faire enfant', answers: [
    { text: 'Pompier', points: 27 }, { text: 'Footballeur', points: 20, alias: ['foot', 'sportif'] }, { text: 'Vétérinaire', points: 17, alias: ['veto'] },
    { text: 'Astronaute', points: 13, alias: ['cosmonaute'] }, { text: 'Maîtresse', points: 10, alias: ['maitre', 'professeur', 'prof'] },
    { text: 'Policier', points: 8, alias: ['police'] },
  ] },
  { q: 'Un ingrédient qu’on met sur une pizza', answers: [
    { text: 'Fromage', points: 32, alias: ['mozzarella', 'emmental'] }, { text: 'Jambon', points: 21 }, { text: 'Champignons', points: 16 },
    { text: 'Tomate', points: 14, alias: ['sauce tomate'] }, { text: 'Olives', points: 9 }, { text: 'Chorizo', points: 5 },
  ] },
  { q: 'Une chose qu’on trouve dans une salle de bain', answers: [
    { text: 'Brosse à dents', points: 29 }, { text: 'Savon', points: 22, alias: ['gel douche'] }, { text: 'Serviette', points: 17 },
    { text: 'Miroir', points: 13, alias: ['glace'] }, { text: 'Shampoing', points: 10 }, { text: 'Rasoir', points: 6 },
  ] },
]

export const SAMPLE_QUESTIONS = [...BASE_QUESTIONS, ...parseQuestions(BANK)]

// Format texte :
//   ? La question
//   Réponse | points
//   Réponse | points | variante, autre variante
// Une ligne vide ou un nouveau « ? » commence la question suivante. Le JSON (tableau de {q, answers}) marche aussi.
export function parseQuestions(text) {
  const t = (text ?? '').trim()
  if (!t) return []
  if (t.startsWith('[') || t.startsWith('{')) {
    try {
      const data = JSON.parse(t)
      return (Array.isArray(data) ? data : [data]).map(cleanQuestion).filter(Boolean)
    } catch { return [] }
  }
  const out = []
  let cur = null
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('?') || line.startsWith('Q:') || line.startsWith('Q :')) {
      if (cur) out.push(cur)
      cur = { q: line.replace(/^(\?|Q\s?:)\s*/, ''), answers: [] }
      continue
    }
    const m = line.match(/^(.+?)\s*[|;:\t]\s*(\d+)\s*(?:[|;]\s*(.*))?$/)
    if (m && cur) cur.answers.push({ text: m[1].replace(/^[-•\d.)\s]+/, '').trim(), points: Number(m[2]), alias: m[3] ? m[3].split(',').map(s => s.trim()).filter(Boolean) : undefined })
    else if (!cur) cur = { q: line, answers: [] } // première ligne sans « ? »
  }
  if (cur) out.push(cur)
  return out.map(cleanQuestion).filter(Boolean)
}

function cleanQuestion(x) {
  const q = (x?.q ?? x?.question ?? '').toString().trim()
  const answers = (x?.answers ?? x?.reponses ?? [])
    .map(a => ({ text: (a.text ?? a.reponse ?? '').toString().trim(), points: Number(a.points ?? a.score ?? 0), ...(a.alias?.length ? { alias: a.alias } : {}) }))
    .filter(a => a.text && a.points > 0)
  if (!q || answers.length < 2) return null
  return { q, answers }
}

export function questionsToText(list) {
  return list.map(q => [`? ${q.q}`, ...q.answers.map(a => `${a.text} | ${a.points}${a.alias?.length ? ` | ${a.alias.join(', ')}` : ''}`)].join('\n')).join('\n\n')
}
