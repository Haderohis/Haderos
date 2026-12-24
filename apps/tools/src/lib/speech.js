// Lecture à voix haute par la voix du téléphone ou de l'ordinateur (rien à télécharger, gratuit).
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
const code = (lang) => lang.replace('_', '-').toLowerCase() // Android écrit « ko_KR »

// La liste des voix arrive parfois après coup
const voices = () => new Promise((resolve) => {
  const now = synth.getVoices()
  if (now.length) { resolve(now); return }
  const done = () => { clearTimeout(timer); synth.removeEventListener?.('voiceschanged', done); resolve(synth.getVoices()) }
  const timer = setTimeout(done, 1000)
  synth.addEventListener?.('voiceschanged', done)
})

let turn = 0
export function stopSpeaking() { turn++; synth?.cancel() }

/** Lit `text`. Renvoie true une fois lu ou interrompu, false si l'appareil n'a pas de voix pour cette langue. */
export async function speak(text, lang) {
  if (!synth) return false
  stopSpeaking()
  const mine = turn
  const list = await voices()
  if (mine !== turn) return true
  const voice = list.find(v => code(v.lang) === code(lang)) ?? list.find(v => code(v.lang).startsWith(lang.slice(0, 2)))
  if (list.length && !voice) return false
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    if (voice) u.voice = voice
    u.rate = 0.8 // un peu plus lent que la normale, pour bien entendre
    u.onend = () => resolve(true)
    u.onerror = (e) => resolve(e.error === 'canceled' || e.error === 'interrupted')
    synth.speak(u)
  })
}
