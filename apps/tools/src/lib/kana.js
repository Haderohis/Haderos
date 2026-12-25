// Prononciation d'un texte japonais, écrite pour un lecteur français (« kon-ni-tchi-wa »).
// Dans data/langues/ja.txt, la lecture des kanjis est entre accolades (食{た}べる) et les mots sont séparés
// par des espaces (le japonais n'en met pas) : ils servent à la prononciation et ne sont pas affichés.
const KANA = {
  あ: 'a', い: 'i', う: 'ou', え: 'é', お: 'o', ぁ: 'a', ぃ: 'i', ぅ: 'ou', ぇ: 'é', ぉ: 'o',
  か: 'ka', き: 'ki', く: 'kou', け: 'ké', こ: 'ko', が: 'ga', ぎ: 'gui', ぐ: 'gou', げ: 'gué', ご: 'go',
  さ: 'sa', し: 'chi', す: 'sou', せ: 'sé', そ: 'so', ざ: 'za', じ: 'dji', ず: 'zou', ぜ: 'zé', ぞ: 'zo',
  た: 'ta', ち: 'tchi', つ: 'tsou', て: 'té', と: 'to', だ: 'da', ぢ: 'dji', づ: 'zou', で: 'dé', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nou', ね: 'né', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fou', へ: 'hé', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bou', べ: 'bé', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pou', ぺ: 'pé', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mou', め: 'mé', も: 'mo', や: 'ya', ゆ: 'you', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'rou', れ: 'ré', ろ: 'ro', わ: 'wa', を: 'o',
}
const SMALL_Y = { ゃ: 'a', ゅ: 'ou', ょ: 'o' }
const SMALL = 'ぁぃぅぇぉ'
const LONG = { a: 'â', i: 'î', ou: 'oû', é: 'ê', o: 'ô' }
const vowelOf = (s) => /(ou|[aiéo])$/.exec(s)?.[1]
const PUNCTUATION = { '。': '. ', '、': ', ', '？': ' ?', '！': ' !' }

const RUBY = /([一-龯々]+)\{([ぁ-んー]+)\}/g
// Katakana → hiragana : mêmes sons, 96 rangs plus haut (« ー » n'est pas concerné)
const hiragana = (s) => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 96))

// Une suite de kana lue d'un trait → syllabes. Deux voyelles qui se suivent n'y font qu'une longue
// (がっこう → gak-kô), mais pas de part et d'autre d'un kanji : 思{おも}う → o-mo-ou.
function syllables(kana, out, doubled = false) { // doubled : la suite d'avant finissait par っ (三{みっ}つ)
  const from = out.length
  for (let n = 0; n < kana.length; n++) {
    const ch = kana[n]
    const last = out.length - 1
    if (ch === 'っ') { doubled = true; continue }
    if (ch === 'ん') { if (last >= 0) out[last] += 'n'; else out.push('n'); continue }
    const before = vowelOf(out[last] ?? '')
    if (ch === 'ー' || (last >= from && ((ch === 'う' && /^(o|ou)$/.test(before)) || (ch === 'い' && /^[ié]$/.test(before)) || (ch === 'お' && before === 'o') || (ch === 'あ' && before === 'a') || (ch === 'え' && before === 'é')))) {
      if (before) out[last] = out[last].slice(0, -before.length) + LONG[before]
      continue
    }
    let s = KANA[ch] ?? ch
    const next = kana[n + 1]
    if (SMALL_Y[next]) { // きょ → kyo, しょ → cho
      s = /^(ch|dj|tch)i$/.test(s) ? s.slice(0, -1) + SMALL_Y[next] : s.replace(/u?i$/, 'y') + SMALL_Y[next]
      n++
    } else if (next && SMALL.includes(next)) { // ティ → ti, ファ → fa
      s = s.replace(/(ou|[aiéo])$/, '') + KANA[next]
      n++
    }
    if (doubled) {
      const stop = /^(ch|[kstpgdbz])/.exec(s)?.[1]
      if (stop && last >= 0) out[last] += stop
      doubled = false
    }
    out.push(s)
  }
  return doubled
}

const PARTICLES = { は: 'wa', へ: 'é', では: 'dé-wa', こんにちは: 'kon-ni-tchi-wa', ちょっと: 'tchot-to' }
function word(token) {
  if (PARTICLES[token]) return PARTICLES[token]
  const out = []
  let at = 0
  let doubled = false
  for (const m of token.matchAll(RUBY)) {
    doubled = syllables(hiragana(token.slice(at, m.index)), out, doubled)
    doubled = syllables(m[2], out, doubled)
    at = m.index + m[0].length
  }
  syllables(hiragana(token.slice(at)), out, doubled)
  // « desu », « masu » : le « ou » final ne s'entend pas
  if (/(です|ます)$/.test(token)) out.splice(-2, 2, `${out[out.length - 2]}ss`)
  return out.join('-')
}

/** Texte de la liste → prononciation à la française, syllabe par syllabe. */
export const pronounce = (text) => text.split(/([ 。、？！])/).map(t => PUNCTUATION[t] ?? (t === ' ' || !t ? t : word(t))).join('').replace(/ +/g, ' ').replace(/ ([.,])/g, '$1').trim()

/** Texte à lire à voix haute : sans espaces ni lectures. */
export const written = (text) => text.replace(RUBY, '$1').replaceAll(' ', '')

/** Texte découpé pour l'affichage : [{ text, reading? }], la lecture se place au-dessus des kanjis. */
export function parts(text) {
  const clean = text.replaceAll(' ', '')
  const out = []
  let at = 0
  for (const m of clean.matchAll(RUBY)) {
    if (m.index > at) out.push({ text: clean.slice(at, m.index) })
    out.push({ text: m[1], reading: m[2] })
    at = m.index + m[0].length
  }
  if (at < clean.length) out.push({ text: clean.slice(at) })
  return out
}
