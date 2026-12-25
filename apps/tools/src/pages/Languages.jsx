import { useEffect, useMemo, useState } from 'react'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import ContentSwap from '../components/ContentSwap'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../hooks/useAuth'
import { toDateStr } from '../lib/date'
import { LANGUAGES, chooseLanguage, fetchChoice, localChoice, wordsSince } from '../lib/languages'
import { speak, stopSpeaking } from '../lib/speech'
import { FOND } from '../lib/visuels'

const PAGE = 20
const shortDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const longDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

// Date du jour, suivie à minuit et au retour dans l'app
function useToday() {
  const [today, setToday] = useState(() => toDateStr(new Date()))
  useEffect(() => {
    const check = () => setToday(toDateStr(new Date()))
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])
  return today
}

export default function Languages() {
  const { user } = useAuth()
  const today = useToday()
  const [choice, setChoice] = useState(() => localChoice(user))
  const [checked, setChecked] = useState(!!choice)
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState(null)
  const [opened, setOpened] = useState(null)

  // Rien sur cet appareil : la langue a peut-être été choisie sur un autre
  useEffect(() => {
    if (checked) return
    let alive = true
    fetchChoice().catch(() => null).then(found => { if (alive) { if (found) setChoice(found); setChecked(true) } })
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const language = LANGUAGES.find(l => l.id === choice?.current && l.words)
  const start = language && choice.start?.[language.id]
  const words = useMemo(() => (language ? wordsSince(language, start ?? today, today) : []), [language, start, today])

  const pick = async (id) => {
    if (id === language?.id) { setPicking(false); return }
    setSaving(id); setError(null)
    try {
      setChoice(await chooseLanguage(id, today))
      setPicking(false)
    } catch { setError('Ton choix n’a pas pu être enregistré. Vérifie ta connexion et réessaie.') }
    setSaving(null)
  }

  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Langues" right={language && (
        <button onClick={() => { setError(null); setPicking(true) }} aria-label={`Langue apprise : ${language.name}. Changer`}
          className="w-9 h-9 rounded-full bg-soft border border-line flex items-center justify-center text-[15px] font-semibold text-dark" style={{ minWidth: 0, minHeight: 0 }}>
          <span lang={language.id}>{language.sign}</span>
        </button>
      )} />
      <main className="relative pt-[92px] pb-16 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto pc-page">
          <ContentSwap id={checked ? `${language?.id ?? 'choix'}-${today}` : 'attente'} className="flex flex-col gap-4">
            {!checked ? (
              <div className="h-[320px] rounded-[24px] bg-surface border border-line animate-pulse" />
            ) : !language ? (
              <>
                <h2 className="text-[22px] font-semibold tracking-tight text-dark leading-tight pt-2">Quelle langue veux-tu apprendre ?</h2>
                <LanguageList started={choice?.start} saving={saving} onPick={pick} className="pc:grid pc:grid-cols-2" />
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
              </>
            ) : (
              <div className="flex flex-col gap-4 pc:grid pc:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] pc:gap-6 pc:items-start">
                {/* Mobile : mot, mots précédents, aide. PC : l'aide passe sous le mot */}
                <div className="contents pc:flex pc:flex-col pc:gap-6 pc:min-w-0">
                  <WordCard word={words[0]} language={language} kicker="Mot du jour" />
                  <ReadingHelp sounds={language.sounds} />
                </div>
                <PastWords words={words.slice(1)} language={language} onOpen={setOpened} />
              </div>
            )}
          </ContentSwap>
        </div>
      </main>

      {picking && (
        <BottomSheet onClose={() => setPicking(false)}>
          <h2 className="text-[20px] font-semibold tracking-tight text-dark">Langue à apprendre</h2>
          <LanguageList current={language?.id} started={choice?.start} saving={saving} onPick={pick} />
          {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        </BottomSheet>
      )}
      {opened && (
        <BottomSheet onClose={() => setOpened(null)}>
          <WordCard word={opened} language={language} kicker={longDate(opened.date)} />
        </BottomSheet>
      )}
    </div>
  )
}

function LanguageList({ current, started, saving, onPick, className = '' }) {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {LANGUAGES.map(({ id, name, native, sign, words }) => (
        <button key={id} disabled={!words || !!saving} onClick={() => onPick(id)} aria-pressed={words ? current === id : undefined}
          className={`w-full text-left rounded-[20px] border p-4 flex items-center gap-3.5 ${words ? `bg-surface ${current === id ? 'border-line-strong' : 'border-line'}` : 'border-dashed border-line-strong'}`}>
          <span lang={id} className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-[20px] font-semibold ${words ? 'bg-aurora text-on-primary' : 'border border-dashed border-line-strong text-muted'}`}>{sign}</span>
          <span className="flex-1 min-w-0">
            <span className={`block text-[16px] font-semibold tracking-tight ${words ? 'text-dark' : 'text-muted'}`}>{name}</span>
            <span lang={id} className="block text-[13px] text-muted">{native}</span>
          </span>
          <span className={`shrink-0 text-[13px] ${words ? 'font-semibold text-dark' : 'text-muted'}`}>
            {!words ? 'Bientôt' : saving === id ? 'Un instant…' : current === id ? 'En cours' : started?.[id] ? 'Reprendre' : 'Commencer'}
          </span>
        </button>
      ))}
    </div>
  )
}

function WordCard({ word, language, kicker }) {
  const [playing, setPlaying] = useState(null) // 'word' | 'phrase'
  const [noVoice, setNoVoice] = useState(false)
  useEffect(() => stopSpeaking, [])

  const listen = async (what) => {
    if (playing === what) { stopSpeaking(); setPlaying(null); return }
    setPlaying(what)
    const ok = await speak(word[what], language.voice)
    setNoVoice(!ok)
    setPlaying(now => (now === what ? null : now))
  }

  return (
    <section className="relative rounded-[24px] overflow-hidden border border-line bg-surface">
      <div className="relative fond" style={{ backgroundImage: `url(${FOND})` }}>
        <div className="voile absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/30" />
        {/* Bassin de koï, Ciel doré (voile masqué) : le mot reste lisible sur le dessin */}
        <div className="absolute inset-0 opacity-70" style={{ background: 'linear-gradient(90deg, var(--c-surface) 45%, transparent)' }} />
        <div className="relative p-5 pc:p-7 min-h-[230px] pc:min-h-[300px] flex flex-col">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{kicker}</p>
          <p className="text-[12px] text-muted mt-0.5">{word.theme}</p>
          <div className="mt-auto pt-6 flex items-end gap-4">
            <div className="flex-1 min-w-0">
              <p lang={language.id} className={`${word.word.length > 5 ? 'text-[36px] pc:text-[52px]' : 'text-[52px] pc:text-[72px]'} font-semibold text-dark leading-[1.15] [word-break:keep-all]`}><Written text={word.word} parts={word.wordParts} size="text-[15px] pc:text-[18px]" /></p>
              <p className="mt-1.5 text-[17px] text-dark/85">{word.said}</p>
              <p className="mt-1 text-[17px] font-semibold tracking-tight text-dark">{word.meaning}</p>
            </div>
            <ListenButton big on={playing === 'word'} onClick={() => listen('word')} label="Écouter le mot" />
          </div>
        </div>
      </div>
      <div className="p-5 pc:p-7 border-t border-line">
        <p className="text-[12px] text-muted">Dans une phrase</p>
        <div className="mt-2 flex items-start gap-4">
          <div className="flex-1 min-w-0">
            <p lang={language.id} className="text-[21px] font-medium text-dark leading-snug [word-break:keep-all]"><Written text={word.phrase} parts={word.phraseParts} /></p>
            <p className="mt-1.5 text-[14px] text-muted leading-snug">{word.phraseSaid}</p>
            <p className="mt-2 text-[15px] text-dark leading-snug">{word.translation}</p>
          </div>
          <ListenButton on={playing === 'phrase'} onClick={() => listen('phrase')} label="Écouter la phrase" />
        </div>
        {noVoice && (
          <p role="alert" className="mt-4 text-[13px] text-warn leading-snug">
            Le son n’a pas marché : cet appareil n’a pas de voix en {language.name.toLowerCase()}. Tu peux en ajouter une dans ses réglages, à « Synthèse vocale ».
          </p>
        )}
      </div>
    </section>
  )
}

// Japonais : la lecture en hiragana, en petit au-dessus des kanjis
function Written({ text, parts, size = 'text-[10px]' }) {
  if (!parts) return text
  return parts.map((p, n) => (p.reading ? <ruby key={n}>{p.text}<rt className={`${size} font-normal text-muted select-none`}>{p.reading}</rt></ruby> : p.text))
}

function ListenButton({ on, onClick, label, big }) {
  return (
    <button onClick={onClick} aria-label={on ? 'Arrêter' : label} aria-pressed={on}
      className={`shrink-0 rounded-full flex items-center justify-center ${big ? 'w-14 h-14 bg-primary text-on-primary' : 'w-11 h-11 bg-soft text-dark'}`}>
      <svg width={big ? 24 : 20} height={big ? 24 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {on ? <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /> : <><path d="M11 5L6.5 9H3v6h3.5L11 19z" fill="currentColor" /><path d="M15 9.2a4 4 0 010 5.6M17.8 6.4a8 8 0 010 11.2" /></>}
      </svg>
    </button>
  )
}

function PastWords({ words, language, onOpen }) {
  const [shown, setShown] = useState(PAGE)
  if (!words.length) return <EmptyState size="sm" kicker="Mots précédents" title="Rien à revoir" subtitle="Ton prochain mot arrive demain." />
  return (
    <section className="rounded-[24px] bg-surface border border-line p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-tight text-dark">Mots précédents</h2>
        <span className="text-[13px] text-muted">{words.length}</span>
      </div>
      <ul className="mt-2 -mb-2 divide-y divide-line">
        {words.slice(0, shown).map(w => (
          <li key={w.date}>
            <button onClick={() => onOpen(w)} className="w-full py-3 flex items-center gap-3 text-left">
              <span className="flex-1 min-w-0">
                <span className="flex items-baseline gap-2 flex-wrap">
                  <span lang={language.id} className="text-[17px] font-semibold text-dark">{w.word}</span>
                  <span className="text-[13px] text-muted">{w.said}</span>
                </span>
                <span className="block text-[14px] text-dark/85 leading-snug">{w.meaning}</span>
              </span>
              <span className="shrink-0 text-[12px] text-muted">{shortDate(w.date)}</span>
            </button>
          </li>
        ))}
      </ul>
      {words.length > shown && (
        <button onClick={() => setShown(n => n + PAGE)} className="mt-4 w-full h-11 rounded-full bg-soft text-[14px] font-semibold text-dark">Voir plus</button>
      )}
    </section>
  )
}

function ReadingHelp({ sounds }) {
  return (
    <section className="order-last pc:order-none rounded-[24px] bg-surface border border-line p-5">
      <h2 className="text-[17px] font-semibold tracking-tight text-dark">Lire la prononciation</h2>
      <dl className="mt-3 flex flex-col gap-2.5">
        {sounds.map(([sound, how]) => (
          <div key={sound} className="flex items-baseline gap-3">
            <dt className="w-[92px] shrink-0 text-[14px] font-semibold text-dark">{sound}</dt>
            <dd className="text-[14px] text-muted leading-snug">{how}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
