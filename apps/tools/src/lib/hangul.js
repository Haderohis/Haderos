// Prononciation d'un texte coréen, écrite pour un lecteur français (« an-nyong-ha-sé-yô »).
// Calculée à partir de l'écriture avec les règles de liaison du coréen, donc jamais à saisir à la main.
// Les rares mots qui échappent aux règles ont leur prononciation entre accolades dans data/langues/ko.txt.
const INITIALS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const FINALS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

const split = (ch) => {
  const n = ch.charCodeAt(0) - 0xac00
  return { i: INITIALS[Math.floor(n / 588)], v: VOWELS[Math.floor((n % 588) / 28)], f: FINALS[n % 28] }
}

const DOUBLE = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' }
const ASPIRATED = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }
const TENSE = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }
const NASAL = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' }
// Consonne finale telle qu'on l'entend : il n'en reste que sept
const STOP = {
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ',
  ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ',
  ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㅁ: 'ㅁ', ㄻ: 'ㅁ', ㅇ: 'ㅇ',
  ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ',
}

// Rencontre entre la fin d'une syllabe et le début de la suivante
function join(a, b) {
  const [first, second] = [...(DOUBLE[a.f] ?? a.f)]
  const last = second ?? first
  if (b.i === 'ㅇ') { // liaison : la consonne finale passe devant la voyelle suivante
    if (!last || last === 'ㅇ') return
    if (last === 'ㅎ') { // ㅎ ne s'entend pas : 많이 → 마니, 좋아요 → 조아요
      if (second) b.i = first
      a.f = ''
      return
    }
    b.i = last === 'ㅅ' && second ? 'ㅆ' : last
    if (b.v === 'ㅣ' && last === 'ㄷ') b.i = 'ㅈ'
    if (b.v === 'ㅣ' && last === 'ㅌ') b.i = 'ㅊ'
    a.f = second ? first : ''
    return
  }
  if (last === 'ㅎ') { // 좋다 → 조타, 괜찮다 → 괜찬타
    a.f = second ? first : ''
    if (ASPIRATED[b.i]) b.i = ASPIRATED[b.i]
    else if (b.i === 'ㅅ') b.i = 'ㅆ'
    else if (b.i === 'ㄴ' && first === 'ㄹ') b.i = 'ㄹ'
    else if (!second) a.f = 'ㄴ'
    return
  }
  const stop = STOP[a.f]
  if (!stop) return
  if (b.i === 'ㅎ' && ASPIRATED[stop]) { // 축하 → 추카, 앉히다 → 안치다
    b.i = ASPIRATED[last === 'ㅈ' ? 'ㅈ' : stop]
    a.f = second ? first : ''
    return
  }
  const tight = NASAL[stop] || (second && 'ㅈㅂㅅㅌ'.includes(second)) // 앉다 → 안따, 짧다 → 짤따
  a.f = stop
  if (NASAL[stop] && 'ㄴㅁㄹ'.includes(b.i)) { // 감사합니다 → 감사함니다
    a.f = NASAL[stop]
    if (b.i === 'ㄹ') b.i = 'ㄴ'
  } else if (tight && TENSE[b.i]) b.i = TENSE[b.i]
  else if (stop === 'ㄴ' && b.i === 'ㄹ') a.f = 'ㄹ' // 연락 → 열락
  else if (stop === 'ㄹ' && b.i === 'ㄴ') b.i = 'ㄹ' // 설날 → 설랄
  else if ('ㅁㅇ'.includes(stop) && b.i === 'ㄹ') b.i = 'ㄴ'
}

const ONSET = { ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss', ㅇ: '', ㅈ: 'dj', ㅉ: 'tj', ㅊ: 'tch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h' }
const VOWEL = { ㅏ: 'a', ㅐ: 'è', ㅑ: 'ya', ㅒ: 'yè', ㅓ: 'o', ㅔ: 'é', ㅕ: 'yo', ㅖ: 'yé', ㅗ: 'ô', ㅘ: 'wa', ㅙ: 'wè', ㅚ: 'wé', ㅛ: 'yô', ㅜ: 'ou', ㅝ: 'wo', ㅞ: 'wé', ㅟ: 'wi', ㅠ: 'you', ㅡ: 'eu', ㅢ: 'eui', ㅣ: 'i' }
const CODA = { '': '', ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng' }

function syllable({ i, v, f }, prev) {
  let on = ONSET[i]
  let vo = VOWEL[v]
  if ('ㅅㅆ'.includes(i) && /^(i|y|wi)/.test(vo)) { on = 'ch'; vo = vo.replace(/^y/, '') } // 시 → chi
  if ('ㅈㅉㅊ'.includes(i)) vo = vo.replace(/^y/, '') // 져 = 저
  if (i === 'ㄱ' && /^[ieéè]/.test(vo)) on = 'gu' // « gui », sinon un Français lirait « ji »
  if (i === 'ㄹ' && prev === 'ㄹ') on = 'l'
  // Après une consonne finale, une consonne double ne s'écrit plus en double : « hak-kyô »
  if (NASAL[prev] && /^(kk|tt|pp|ss)/.test(on)) on = on.slice(1)
  return on + vo + CODA[f]
}

function word(text) {
  const parts = [...text].map(split)
  parts.forEach((p, n) => { if (p.v === 'ㅢ' && (n || p.i !== 'ㅇ')) p.v = n && n === parts.length - 1 && p.i === 'ㅇ' ? 'ㅔ' : 'ㅣ' })
  for (let n = 0; n < parts.length - 1; n++) join(parts[n], parts[n + 1])
  parts[parts.length - 1].f = STOP[parts[parts.length - 1].f] ?? ''
  return parts.map((p, n) => syllable(p, parts[n - 1]?.f)).join('-')
}

/** Texte coréen → prononciation à la française, syllabe par syllabe. `물고기{물꼬기}` : dit comme entre accolades. */
export function pronounce(text) {
  const said = text.replace(/[가-힣]+\{([가-힣]+)\}/g, '$1')
    // « 할 수 있어요 », « 올 거예요 » : la consonne se durcit après ce ㄹ
    .replace(/([가-힣]) (수 [있없]|거예요)/g, (all, before, after) => (split(before).f === 'ㄹ' ? `${before} ${after[0] === '수' ? '쑤' : '꺼'}${after.slice(1)}` : all))
  return said.replace(/[가-힣]+/g, word)
}

/** Texte à afficher et à lire à voix haute : sans les accolades de prononciation. */
export const written = (text) => text.replace(/\{[^}]*\}/g, '')
