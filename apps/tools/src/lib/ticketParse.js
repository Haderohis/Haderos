// Lecture d'un billet d'avion (texte extrait du PDF, sur le téléphone : rien n'est envoyé ailleurs).
// Heuristiques : n° de vol (AF 1234), codes aéroport (CDG), heures (07:10), dates (15/12/2026, 15 DEC 2026,
// 15 décembre, 2026-12-15…). Chaque n° de vol devient un segment ; on cherche ses infos autour de lui.

const MONTHS = {
  jan: 1, janv: 1, janvier: 1, january: 1, ene: 1, enero: 1, janeiro: 1, januar: 1, gen: 1,
  feb: 2, fev: 2, fevr: 2, fevrier: 2, february: 2, febrero: 2, fevereiro: 2, februar: 2,
  mar: 3, mars: 3, march: 3, marzo: 3, marco: 3, marz: 3,
  apr: 4, avr: 4, avril: 4, april: 4, abr: 4, abril: 4,
  may: 5, mai: 5, mayo: 5, maio: 5,
  jun: 6, juin: 6, june: 6, junio: 6, junho: 6, juni: 6, giu: 6,
  jul: 7, juil: 7, juillet: 7, july: 7, julio: 7, julho: 7, juli: 7, lug: 7,
  aug: 8, aou: 8, aout: 8, august: 8, ago: 8, agosto: 8,
  sep: 9, sept: 9, septembre: 9, september: 9, septiembre: 9, setembro: 9, set: 9,
  oct: 10, octobre: 10, october: 10, octubre: 10, out: 10, outubro: 10, okt: 10, oktober: 10, ott: 10,
  nov: 11, novembre: 11, november: 11, noviembre: 11, novembro: 11,
  dec: 12, decembre: 12, december: 12, dic: 12, diciembre: 12, dez: 12, dezembro: 12, dezember: 12,
}

// Mots de 3 lettres en majuscules qui ne sont pas des aéroports
const NOT_AIRPORT = new Set(('EUR USD GBP CHF JPY CAD AUD PNR REF TAX VAT TVA UTC GMT CET THE AND FOR YOU NOT ETA ETD ' +
  'MON TUE WED THU FRI SAT SUN LUN MER JEU VEN SAM DIM JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC AVR MAI JUI AOU ' +
  'DEP ARR PAX ADT CHD INF SEQ BAG NOM MRS MME MLE MME DOB VIA OPS CIA REC BCN0 PDF WWW COM NET ORG HTTP NIF CIF DNI ' +
  'ECO ECON BUS FIR ECT TKT NUM NUL OUI NON YES SSR OSI FQT API APP AIR VOL TER GAT ROW SEA KGS ONE TWO TEL FAX').split(' '))

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const pad = (n) => String(n).padStart(2, '0')

// Toutes les dates trouvées dans une ligne → 'YYYY-MM-DD' (année devinée si absente)
function findDates(line, guessYear) {
  const out = []
  let m
  const iso = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g
  while ((m = iso.exec(line))) out.push({ i: m.index, d: `${m[1]}-${pad(m[2])}-${pad(m[3])}` })
  const num = /\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2}|\d{2})\b/g
  while ((m = num.exec(line))) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    if (Number(m[2]) <= 12 && Number(m[1]) <= 31) out.push({ i: m.index, d: `${y}-${pad(m[2])}-${pad(m[1])}` })
  }
  // 15 DEC 2026 · 15DEC26 · 15 décembre · 15-dec-2026
  const txt = /\b(\d{1,2})[\s.-]?([A-Za-zÀ-ÿ]{3,10})\.?[\s,.-]*((?:20)?\d{2})?\b/g
  while ((m = txt.exec(line))) {
    const mo = MONTHS[norm(m[2]).replace(/\.$/, '')]
    if (!mo || Number(m[1]) > 31) continue
    let y = m[3] ? Number(m[3]) : null
    if (y != null && y < 100) y += 2000
    if (y != null && (y < 2000 || y > 2100)) y = null
    out.push({ i: m.index, d: `${y ?? guessYear(mo, Number(m[1]))}-${pad(mo)}-${pad(m[1])}` })
  }
  // Dec 15, 2026 · December 15
  const en = /\b([A-Za-z]{3,9})\.?\s(\d{1,2})(?:st|nd|rd|th)?,?\s?(20\d{2})?\b/g
  while ((m = en.exec(line))) {
    const mo = MONTHS[norm(m[1])]
    if (!mo || Number(m[2]) > 31) continue
    out.push({ i: m.index, d: `${m[3] ?? guessYear(mo, Number(m[2]))}-${pad(mo)}-${pad(m[2])}` })
  }
  return out.sort((a, b) => a.i - b.i).map(x => x.d)
}

const TIME = /\b([01]?\d|2[0-3])\s?[:hH]\s?([0-5]\d)\b/g
const BOARDING = /board|embarq|porte|gate|cl[oô]tur|closes|clos|ferm|check.?in|enregistr|deadline|limite|presentez|present/i
const FLIGHT = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b/g
const FLIGHT_LINE = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{2,4}\b/

function airportsIn(line) {
  const out = []
  let m
  // « Paris (CDG) » / « Paris Charles de Gaulle (CDG) »
  const par = /([A-Za-zÀ-ÿ'’. -]{2,40}?)\s*\(([A-Z]{3})\)/g
  const seen = new Set()
  while ((m = par.exec(line))) {
    if (NOT_AIRPORT.has(m[2])) continue
    const city = m[1].trim().replace(/^(de|from|to|à|a|vers|depuis|départ|arrivée|departure|arrival)\s+/i, '').split(/\s{2,}/).pop()
    out.push({ i: m.index, code: m[2], label: city && city.length <= 30 ? `${m[2]} ${city}` : m[2] })
    seen.add(m.index + m[0].length - 4)
  }
  const bare = /\b([A-Z]{3})\b/g
  while ((m = bare.exec(line))) {
    if (NOT_AIRPORT.has(m[1]) || seen.has(m.index)) continue
    if (line[m.index - 1] === '(') continue
    out.push({ i: m.index, code: m[1], label: m[1] })
  }
  return out.sort((a, b) => a.i - b.i)
}

const timesIn = (line) => (BOARDING.test(line) ? [] : [...line.matchAll(TIME)].map(m => `${pad(m[1])}:${m[2]}`))

/**
 * @param {string[]} lines  lignes du PDF dans l'ordre de lecture
 * @param {{ start?: string, end?: string }} trip  dates du voyage (pour deviner l'année)
 * @returns {{ from, to, date, dep, arr_date, arr, number }[]}
 */
export function parseTicket(lines, trip = {}) {
  const refYear = Number((trip.start_date ?? new Date().toISOString()).slice(0, 4))
  const refMonth = Number((trip.start_date ?? new Date().toISOString()).slice(5, 7))
  const guessYear = (mo) => (mo < refMonth - 6 ? refYear + 1 : refYear)
  const clean = lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)

  // Occurrences de n° de vol (avec au moins un aéroport ou une heure à proximité)
  const found = new Map()
  clean.forEach((line, li) => {
    for (const m of line.matchAll(FLIGHT)) {
      const number = `${m[1]} ${m[2]}`.replace(/^0+/, '')
      if (/^\d/.test(m[1]) && /^\d/.test(m[2]) && m[1].length === 2 && /\d{2}/.test(m[1])) continue
      // Contexte : la ligne du vol seule si elle suffit, sinon les lignes suivantes, puis les précédentes
      // (sans déborder sur la ligne d'un autre vol)
      const isFlightLine = (k) => k !== li && FLIGHT_LINE.test(clean[k] ?? '')
      let lo = li, hi = li
      while (hi < li + 3 && hi + 1 < clean.length && !isFlightLine(hi + 1)) hi++
      while (lo > li - 2 && lo - 1 >= 0 && !isFlightLine(lo - 1)) lo--
      const windows = [[li, li], [li, hi], [lo, hi]]
      let best = null
      for (const [a, b] of windows) {
        const ctx = clean.slice(a, b + 1)
        const airports = ctx.flatMap(airportsIn).filter(x => !number.replace(' ', '').startsWith(x.code))
        const times = ctx.flatMap(timesIn)
        const dates = ctx.flatMap(l => findDates(l, guessYear))
        const score = Math.min(airports.length, 2) * 2 + Math.min(times.length, 2) + (dates.length ? 1 : 0)
        if (!best || score > best.score) best = { airports, times, dates, score }
        if (airports.length >= 2 && times.length >= 2) break
      }
      const { airports, times, dates, score } = best
      if (score < 2) continue
      const prev = found.get(number)
      if (!prev || score > prev.score) found.set(number, { number, li, airports, times, dates, score })
    }
  })

  let segs = [...found.values()].sort((a, b) => a.li - b.li)

  // Un seul vol et peu d'infos autour (carte d'embarquement) : on prend tout le document
  if (segs.length <= 1) {
    const all = {
      airports: clean.flatMap(airportsIn),
      times: clean.flatMap(timesIn),
      dates: clean.flatMap(l => findDates(l, guessYear)),
    }
    if (segs.length === 1) {
      const s = segs[0]
      if (s.airports.length < 2) s.airports = all.airports
      if (s.times.length < 2) s.times = s.times.length ? [...s.times, ...all.times.filter(t => !s.times.includes(t))] : all.times
      if (!s.dates.length) s.dates = all.dates
    } else if (all.airports.length >= 2) {
      segs = [{ number: '', ...all }]
    }
  }

  return segs.map(s => {
    const uniq = []
    for (const a of s.airports) if (!uniq.some(u => u.code === a.code)) uniq.push(a)
    const date = s.dates[0] ?? trip.start_date ?? ''
    const dep = s.times[0] ?? ''
    const arr = s.times[1] ?? ''
    let arrDate = s.dates[1] && s.dates[1] >= date ? s.dates[1] : date
    if (arrDate === date && dep && arr && arr < dep && date) {
      const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + 1)
      arrDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }
    return { from: uniq[0]?.label ?? '', to: uniq[1]?.label ?? '', date, dep, arr_date: arrDate, arr, number: s.number }
  })
}
