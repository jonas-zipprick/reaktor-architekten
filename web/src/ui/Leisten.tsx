import { RICHTUNG_TEXT, type Richtung } from '../game/ausbreitung.ts'
import { darfUebergeben, mussUebergeben } from '../game/partie.ts'
import type { GameState } from '../game/types.ts'
import { ABLAGE_TITEL, stueckName } from './erklaerung.ts'
import type { Tipp } from './einfuehrung.ts'
import type { Spiel } from './useSpiel.ts'

export function Rubel({ wert, vorzeichen }: { wert: number; vorzeichen?: boolean }) {
  return (
    <span className="rubel">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="13" r="10.5" fill="#8a5a12" />
        <circle cx="12" cy="11.5" r="10.5" fill="#e9b23a" />
        <circle cx="12" cy="11.5" r="8.2" fill="none" stroke="#8a5a12" strokeWidth="1.2" />
        <path d="M9.5 17V6.500h3.600a2.9 2.9 0 0 1 0 5.800H8M8 14.600h5" fill="none" stroke="#5b3a08" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
      <b>{vorzeichen && wert > 0 ? `+${wert}` : wert < 0 ? `−${-wert}` : wert}</b>
      <span className="nur-vorleser"> Rubel</span>
    </span>
  )
}

export function Kopf({ s, onMenue }: { s: GameState; onMenue: () => void }) {
  return (
    <header className="kopf">
      <div className="spieler">
        {s.players.map((p, i) => (
          <div key={i} className={`namensschild ${i === s.aktiv ? 'dran' : ''}`}>
            <span className="name">{p.name}</span>
            <Rubel wert={p.rubel} />
          </div>
        ))}
        <div className={`kasse ${s.schichtkasse < 0 ? 'minus' : ''}`} title="Erst die Übergabe sichert dieses Geld.">
          <span className="wort">Schichtkasse</span>
          <Rubel wert={s.schichtkasse} vorzeichen />
        </div>
      </div>
      <div className="rechts">
        <span className="runde">Runde {s.runde}</span>
        <button className="menueknopf" onClick={onMenue} aria-label="Menü">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <span>Menü</span>
        </button>
      </div>
    </header>
  )
}

export function Handschuh({ voll }: { voll: boolean }) {
  return (
    <svg viewBox="0 0 24 26" className={`handschuh ${voll ? '' : 'leer'}`} aria-hidden="true">
      <path
        d="M6 25v-6Q2 15 2 11.5 2 9.5 3.6 9.5 5 9.5 5.6 12V5q0-1.8 1.6-1.800T8.8 5V3.200Q8.8 1.4 10.4 1.400T12 3.200V4.400q0-1.6 1.6-1.600t1.6 1.600V6.400q0-1.5 1.5-1.500t1.5 1.500V14q0 3-2 5v6z"
        stroke="#2b2420"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6 21.500h10.2" stroke="#2b2420" strokeWidth="1.5" />
    </svg>
  )
}

function Handgriffe({ s }: { s: GameState }) {
  const max = Math.max(s.balance.handgriffe, s.handgriffe)
  return (
    <div className="handgriffe" role="img" aria-label={`${s.handgriffe} Handgriffe übrig`} title="Jeder Handgriff trägt einen Chip an einen anderen Ort.">
      {Array.from({ length: max }, (_, i) => (
        <Handschuh key={i} voll={i < s.handgriffe} />
      ))}
    </div>
  )
}

function ortName(s: GameState, o: number | string): string {
  if (typeof o === 'string') return ABLAGE_TITEL[o as keyof typeof ABLAGE_TITEL]
  const z = s.plaetze[o]
  return z ? stueckName(z) : 'Platz'
}

/** Wenige Worte für die Schrittzeile. Der ausführliche Text bleibt im Schichtbuch. */
export function ereignisKurz(schritt: { titel: string; zeilen: { text: string }[]; richtung?: string }): string {
  const text = schritt.zeilen.map((z) => z.text).join(' ')
  if (schritt.titel === 'Richtung') return text.replace(/\.$/, '')
  if (schritt.titel.includes('→')) return schritt.titel
  if (schritt.titel === 'Neutron') {
    if (text.includes('hält das Neutron auf')) return 'Stab hält'
    if (text.includes('Kein Uran')) return 'Neutron daneben'
    if (text.includes('Schadensmarker')) return 'Neutron: Schaden'
    if (text.includes('Getroffen')) return 'Uran steigt'
    return 'Neutron'
  }
  if (schritt.titel === 'Wärme') {
    if (text.includes('Übertragung: 0')) return 'Wärme ohne Wirkung'
    if (text.startsWith('Uran')) return 'Uran heizt'
    if (text.startsWith('Wasser')) return 'Wasser gibt Wärme'
    return 'Wärme'
  }
  if (schritt.titel === 'Kante') return 'Frequenz gleicht'
  if (schritt.titel === 'Turbine') {
    if (text.includes('Kein Frequenz')) return 'Turbine daneben'
    if (text.includes('bleibt')) return 'Turbine ohne Wirkung'
    return 'Turbine hebt'
  }
  if (schritt.titel === 'Verbraucher') {
    if (text.includes('Kein Verbraucher')) return 'Verbrauch daneben'
    if (text.includes('bleibt')) return 'Verbraucher bleibt'
    if (text.includes('steigt')) return 'Verbraucher steigt'
    return 'Verbraucher'
  }
  if (schritt.titel === 'Verbrauch') return text.includes('behält') ? 'Verbraucher würfelt' : 'Verbraucher steht'
  if (schritt.titel === 'Uran') return 'Uran kühlt'
  if (schritt.titel === 'Verbraucherschäden') return 'Verbraucher zerstört'
  if (schritt.titel === 'Ufer') return 'Ufer kühlt'
  if (schritt.titel === 'Verseuchung') return 'Verseuchung'
  if (schritt.titel === 'Natur') return text.includes('Kopf') ? 'Natur wirft' : 'Natur offen'
  if (schritt.titel === 'Brennstoff') return text.includes('schmilzt') ? 'Kern schmilzt' : 'Brennstoff'
  if (schritt.titel === 'Kernschmelze') return 'Kern schmilzt'
  return schritt.titel
}

/** Die eine Zeile über dem, was gleich passiert, gerade passiert oder in der Hand liegt. */
export function Ansage({ spiel, tipp, onLog }: { spiel: Spiel; tipp: Tipp | null; onLog: () => void }) {
  const { s, film, hand, blick, meldung, zuletzt, ziele } = spiel
  if (!s) return null
  if (film) {
    const schritt = film.steps[Math.min(film.i, film.steps.length - 1)]
    const kurz = ereignisKurz(schritt)
    return (
      <div className="ansage film" onClick={spiel.weiter} role="status">
        <span className="satz">{film.wassili ? `Wassili: ${kurz}` : kurz}</span>
        <button
          className="textknopf"
          onClick={(e) => {
            e.stopPropagation()
            spiel.weiter()
          }}
        >
          Weiter
        </button>
        <button
          className="textknopf"
          onClick={(e) => {
            e.stopPropagation()
            spiel.ueberspringen()
          }}
        >
          Überspringen
        </button>
      </div>
    )
  }
  if (hand !== null) {
    const stab = hand === 'kiste-stab' ? spiel.stabWert : typeof hand === 'number' && s.plaetze[hand]?.teil === 'stab' ? s.plaetze[hand]!.wert : null
    return (
      <div className="ansage hand">
        <span className="satz">
          <b>{typeof hand === 'string' ? `Aus ${ABLAGE_TITEL[hand as keyof typeof ABLAGE_TITEL]}` : ortName(s, hand)}</b> in der Hand.{' '}
          {stab !== null
            ? hand === 'kiste-stab'
              ? 'Wähl den Wert, dann einen freien Platz.'
              : `Trag ihn an einen leuchtenden Ort, oder verstell ihn hier${s.phase === 'spiel' ? ', das kostet einen Handgriff' : ''}.`
            : ziele.size === 0
              ? 'Dafür gibt es gerade keinen Platz.'
              : 'Tipp einen leuchtenden Ort, oder noch einmal darauf zum Zurücklegen.'}
        </span>
        {stab !== null && (
          <span className="stabwahl" role="group" aria-label="Stabwert">
            <span className="stabwahl-wort">{hand === 'kiste-stab' ? 'Wert beim Legen' : s.phase === 'spiel' ? 'Verstellen, 1 Handgriff' : 'Verstellen'}</span>
            {[1, 2, 3, 4, 5, 6].map((k) => (
              <button
                key={k}
                className={`stabwert ${k === stab ? 'an' : ''} ${tipp?.wert === k && tipp.von === hand ? 'zeigt' : ''}`}
                aria-pressed={k === stab}
                onClick={() => (hand === 'kiste-stab' ? spiel.setStabWert(k) : typeof hand === 'number' && k !== stab ? spiel.stelle(hand, k) : undefined)}
              >
                {k}
              </button>
            ))}
          </span>
        )}
        <button className="textknopf" onClick={spiel.legZurueck}>
          Zurücklegen
        </button>
      </div>
    )
  }
  if (meldung) {
    return (
      <div key={meldung.nr} className={`ansage meldung ${meldung.schlecht ? 'schlecht' : ''}`} role="alert">
        <span className="satz">{meldung.text}</span>
      </div>
    )
  }
  if (tipp) {
    return (
      <div className="ansage tipp" role="status">
        <span className="wer">Wassili:</span>
        <span className="satz">{tipp.text}</span>
      </div>
    )
  }
  const wichtig = (blick?.zeilen ?? []).filter((z) => z.ton !== 'info').slice(0, 3)
  const vorher = zuletzt.flatMap((x) => x.zeilen).filter((z) => z.ton === 'schlimm' || z.ton === 'warn').slice(-2)
  const zeigt = Boolean(blick && (blick.schritte.length > 0 || blick.wirkungen.length > 0))
  if (!blick?.schmilzt && wichtig.length === 0 && vorher.length === 0 && !zeigt) return <div className="ansage-platz" aria-hidden="true" />
  return (
    <div className={`ansage gleich ${blick?.schmilzt ? 'alarm' : ''}`}>
      {(blick?.schmilzt || wichtig.length > 0 || zeigt) && (
        <span className="gleich-zeile">
          <span className="kopfwort">Gleich</span>
          <span className="satz">{blick?.schmilzt ? 'Kernschmelze, wenn du nichts tust. ' : ''}{wichtig.length ? wichtig.map((z) => z.text).join(' ') : 'Pfeile und Zahlen zeigen, was gleich passiert. Würfe bleiben offen.'}</span>
          {blick && blick.schritte.length > 0 && (
            <button className="textknopf" onClick={spiel.zeigeTakt}>
              Takt ansehen
            </button>
          )}
        </span>
      )}
      {vorher.length > 0 && (
        <button className="zuletzt" onClick={onLog}>
          <span className="kopfwort">Zuletzt</span> {vorher.map((z) => z.text).join(' ')}
        </button>
      )}
    </div>
  )
}

const PFEILE: { richtung: Richtung; lage: string; pfad: string }[] = [
  { richtung: 'SN', lage: 'hoch', pfad: 'M12 19 V5 M6 11 L12 5 L18 11' },
  { richtung: 'OW', lage: 'links', pfad: 'M19 12 H5 M11 6 L5 12 L11 18' },
  { richtung: 'NS', lage: 'runter', pfad: 'M12 5 V19 M6 13 L12 19 L18 13' },
  { richtung: 'WO', lage: 'rechts', pfad: 'M5 12 H19 M13 6 L19 12 L13 18' },
]

export function Fuss({ spiel, tipp, onLog }: { spiel: Spiel; tipp: Tipp | null; onLog: () => void }) {
  const s = spiel.s as GameState
  const muss = mussUebergeben(s)
  const darf = darfUebergeben(s)
  const gesperrt = Boolean(spiel.film) || s.phase !== 'spiel'
  const leer = s.handgriffe <= 0 && !muss
  return (
    <footer className="fuss">
      <Ansage spiel={spiel} tipp={tipp} onLog={onLog} />
      <div className="werkzeug">
        <Handgriffe s={s} />
        <button className="textknopf zurueck" onClick={spiel.zurueck} disabled={!spiel.kannZurueck} aria-label="Rückgängig">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" transform="translate(0 -1.5)" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="wort">Rückgängig</span>
        </button>
        <button className={`knopf uebergabe ${tipp?.knopf === 'uebergabe' ? 'zeigt' : ''} ${muss ? 'haupt' : ''} ${darf.ok ? '' : 'matt'}`} disabled={gesperrt} onClick={spiel.uebergib}>
          <span className="lang">Schicht übergeben</span>
          <span className="kurz">Übergeben</span>
        </button>
        <div className={`richtungswahl ${leer && !gesperrt ? 'zeigt' : ''}`} role="group" aria-label="Richtung wählen">
          {PFEILE.map(({ richtung, lage, pfad }) => (
            <button
              key={richtung}
              className={`knopf haupt richtung-knopf ${lage} ${muss ? 'matt' : ''}`}
              disabled={gesperrt}
              aria-label={RICHTUNG_TEXT[richtung]}
              onClick={() => spiel.waehleRundeRichtung(richtung)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={pfad} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </footer>
  )
}
