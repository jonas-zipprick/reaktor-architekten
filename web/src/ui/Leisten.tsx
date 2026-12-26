import { darfUebergeben, karteSpielbar, kartenZiele, mussUebergeben } from '../game/ablauf.ts'
import { dampf, feld, n } from '../game/anlage.ts'
import { CARD_INFO } from '../game/karten.ts'
import { gratisReparatur, pruefe } from '../game/moves.ts'
import type { Fam, GameState } from '../game/types.ts'
import { handChips, Faecher } from './Brett.tsx'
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
  if (!s.mechanics.handgriffLimit) return null
  return (
    <div className="handgriffe" role="img" aria-label={`${s.handgriffe} Handgriffe übrig`} title="Jede Chipbewegung kostet einen Handgriff.">
      {Array.from({ length: max }, (_, i) => (
        <Handschuh key={i} voll={i < s.handgriffe} />
      ))}
      {gratisReparatur(s) && <span className="gratis">+1 Reparatur</span>}
    </div>
  )
}

/** Lange Amtswörter brechen auf der schmalen Karte an der richtigen Fuge um. */
const FUGEN = ['Wasser|ministerium', 'Unbedenk|lichkeits|bescheinigung', 'Festbe|leuchtung', 'Strom|ausfall']
const mitFugen = (name: string) => FUGEN.reduce((t, f) => t.replace(f.replaceAll('|', ''), f.replaceAll('|', '\u00ad')), name)

const WORT: Record<Fam, [string, string]> = {
  wasser: ['Wasser', 'Wasser'],
  dampf: ['Dampf', 'Dampf'],
  uran: ['Uran', 'Uran'],
  waerme: ['Wärme', 'Wärme'],
  schwarz: ['schwarzer Chip', 'schwarze Chips'],
  dreh: ['Drehzahl', 'Drehzahl'],
  stecker: ['Netzstecker', 'Netzstecker'],
}

export function Gefahr({ wert }: { wert: number }) {
  const prozent = Math.round(wert * 100)
  const stufe = wert >= 0.34 ? 'rot' : wert >= 0.08 ? 'gelb' : 'ruhig'
  return (
    <span className={`gefahrmesser ${stufe}`} title="Wie wahrscheinlich der Kern beim nächsten Rundenende schmilzt.">
      <svg viewBox="0 0 44 26" aria-hidden="true">
        <path d="M4 23A18 18 0 0 1 40 23" fill="none" stroke="#6e9a3a" strokeWidth="5" />
        <path d="M22 5A18 18 0 0 1 34.7 10.3" fill="none" stroke="#e2a72e" strokeWidth="5" />
        <path d="M34.7 10.300A18 18 0 0 1 40 23" fill="none" stroke="#c5402d" strokeWidth="5" />
        <path d="M22 23L7 23" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" style={{ transform: `rotate(${Math.min(1, Math.sqrt(wert)) * 180}deg)`, transformOrigin: '22px 23px', transition: 'transform .4s' }} />
        <circle cx="22" cy="23" r="3" fill="currentColor" />
      </svg>
      <span>
        <small>Schmelzgefahr</small>
        <b>{prozent} %</b>
      </span>
    </span>
  )
}

/** Die eine Zeile über dem, was gleich passiert, gerade passiert oder in der Hand liegt. */
export function Ansage({ spiel, tipp, vorschauAn, onVorschau, onLog }: { spiel: Spiel; tipp: Tipp | null; vorschauAn: boolean; onVorschau: (an: boolean) => void; onLog: () => void }) {
  const { s, film, hand, karte, blick, gefahr, meldung, zuletzt } = spiel
  if (!s) return null
  if (film) {
    const schritt = film.steps[Math.min(film.i, film.steps.length - 1)]
    return (
      <div className="ansage film" onClick={spiel.weiter} role="status">
        <div className="film-kopf">
          <b>{film.wassili ? 'Genosse Wassili hat Dienst' : schritt.titel}</b>
          <span className="punkte">
            {film.steps.map((_, i) => (
              <i key={i} className={i <= film.i ? 'an' : ''} />
            ))}
          </span>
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
        <ul>
          {(film.fliegt ? [] : schritt.zeilen).map((z, i) => (
            <li key={i} className={z.ton}>
              {z.text}
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (hand) {
    const t = feld(s, hand.from)
    if (!t) return null
    return (
      <div className="ansage hand">
        <Faecher chips={handChips(t, hand.fam, hand.n)} groesse={30} />
        <span className="satz">
          <b>
            {t.kind === 'lager' ? 'Uran' : `${hand.n} ${WORT[hand.fam][hand.n === 1 ? 0 : 1]}`}
          </b>{' '}
          {spiel.ziele.size === 0
            ? `in der Hand. ${keinZiel(s, hand.fam, hand.from)}`
            : t.kind === 'lager'
              ? `am Kran. Geht auf ${listeNamen(s, spiel.ziele)}.`
              : `in der Hand. Geht auf ${listeNamen(s, spiel.ziele)}.`}
        </span>
        {hand.max > 1 && (t.kind !== 'lager' || s.tiles.some((x) => x.kind === 'stab')) && (
          <span className="menge">
            <button onClick={() => spiel.menge(-1)} disabled={hand.n <= 1} aria-label="Einen weniger">
              −
            </button>
            <button onClick={() => spiel.menge(1)} disabled={hand.n >= hand.max} aria-label="Einen mehr">
              +
            </button>
          </span>
        )}
        <button className="textknopf" onClick={spiel.legZurueck}>
          Zurücklegen
        </button>
      </div>
    )
  }
  if (karte !== null) return <KarteGross spiel={spiel} index={karte} />
  if (meldung && !meldung.tileId) {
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
        {gefahr >= 0.08 && <Gefahr wert={gefahr} />}
      </div>
    )
  }
  const wichtig = zuletzt.flatMap((x) => x.zeilen).filter((z) => z.ton === 'schlimm' || z.ton === 'warn').slice(-2)
  return (
    <div className="ansage gleich">
      <button className={`gleich-knopf ${vorschauAn ? 'an' : ''}`} aria-pressed={vorschauAn} onClick={() => onVorschau(!vorschauAn)} title="Zeigt, was am Rundenende von selbst fließt.">
        <span className="kopfwort">Gleich</span>
        <span className="satz">{blick ? gleichText(s, blick) : ''}</span>
      </button>
      <Gefahr wert={gefahr} />
      {zuletzt.length > 0 && (
        <button className="zuletzt" onClick={onLog}>
          <span className="kopfwort">Zuletzt</span> {wichtig.length > 0 ? wichtig.map((z) => z.text).join(' ') : 'Keine besonderen Vorkommnisse.'}
        </button>
      )}
    </div>
  )
}

function listeNamen(s: GameState, ziele: Map<string, number>): string {
  const namen = [...ziele.keys()].map((id) => feld(s, id)?.name).filter((n): n is string => Boolean(n))
  if (namen.length <= 1) return namen[0] ?? 'kein Feld'
  return `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}`
}

function keinZiel(s: GameState, fam: Fam, from: string): string {
  const gruende = s.tiles.map((t) => pruefe(s, fam, from, t.id).grund).filter(Boolean)
  const zaehler = new Map<string, number>()
  for (const g of gruende) zaehler.set(g, (zaehler.get(g) ?? 0) + 1)
  return [...zaehler].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Dafür gibt es gerade keinen Platz.'
}

function gleichText(s: GameState, b: NonNullable<Spiel['blick']>): string {
  if (b.geschmolzen) return 'Kernschmelze, wenn du nichts tust.'
  if (!s.warAmNetz) {
    const jetzt = n(s.tiles.find((t) => t.kind === 'turbine')!, 'dreh')
    if (jetzt === s.balance.syncDrehzahl) return `Drehzahl ${jetzt} passt. Netzstecker jetzt ins Netz${b.drehzahl === jetzt ? '' : `, sonst sind es ${b.drehzahl}`}.`
    if (b.drehzahl === s.balance.syncDrehzahl) return `Drehzahl ${b.drehzahl}, bereit fürs Netz`
    if (b.drehzahl > 0) return `Drehzahl ${b.drehzahl}, das Netz will ${s.balance.syncDrehzahl}`
    const kammern = s.tiles.filter((t) => t.kind === 'kammer')
    if (kammern.every((t) => n(t, 'uran') === 0)) return 'Nichts. In der Kammer fehlt Uran.'
    if (dampf(s.tiles.find((t) => t.kind === 'turbine')!) > 0) return b.drehzahl === s.balance.syncDrehzahl ? `Drehzahl ${b.drehzahl}, bereit fürs Netz` : `Drehzahl ${b.drehzahl}, das Netz will ${s.balance.syncDrehzahl}`
    if (s.tiles.some((t) => t.kind === 'turbine' && ((t.chips.abdampf ?? 0) + (t.chips.strahlabdampf ?? 0)) > 0)) return 'Abdampf liegt noch auf der Turbine. Trag ihn zum Kondensator oder in den Fluss.'
    if (s.tiles.some((t) => (t.kind === 'kammer' || t.kind === 'tauscher' || t.kind === 'trommel') && dampf(t) > 0)) return 'Dampf liegt noch nicht auf der Turbine. Trag ihn selbst hin, oder am Bypass vorbei.'
    return 'Kein frischer Dampf auf der Turbine. In der Kammer fehlt Wasser, oder der Dampf liegt noch dort.'
  }
  const v = b.spannung
  const teile = [`${b.strom} Strom`, `Bedarf ${b.bedarf}`]
  if (b.nachher.stats.ueberspannung > s.stats.ueberspannung) teile.push('Überspannung')
  else if (b.nachher.stats.blackout > s.stats.blackout) teile.push('Blackout')
  else teile.push(`Spannung ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`)
  if (b.strom === 0 && b.drehzahl > 0 && b.nachher.tiles.some((t) => t.kind === 'generator' && t.chips.stecker)) teile.push(`Drehzahl ${b.drehzahl}`)
  return teile.join(', ')
}

function KarteGross({ spiel, index }: { spiel: Spiel; index: number }) {
  const s = spiel.s as GameState
  const id = s.players[s.aktiv].hand[index]
  if (!id) return null
  const info = CARD_INFO[id]
  const darf = karteSpielbar(s, id)
  const tisch = darf.ok && kartenZiele(s, id) === 'tisch'
  return (
    <div className="ansage karte-gross">
      <div className="satz">
        <b>{info.name}</b>
        <span>{info.text}</span>
      </div>
      {tisch ? (
        <button className="knopf" onClick={() => spiel.spiele(index)}>
          Ausspielen
        </button>
      ) : (
        <span className="hinweis">{darf.ok ? 'Tippe auf ein leuchtendes Feld.' : darf.grund}</span>
      )}
      <button className="textknopf" onClick={() => spiel.waehleKarte(null)}>
        Behalten
      </button>
    </div>
  )
}

export function Handkarten({ spiel }: { spiel: Spiel }) {
  const { s, karte, film } = spiel
  if (!s || !s.mechanics.kontakte) return null
  // Während der Übergabe liegen die Karten verdeckt, sonst sieht sie der Vorgänger.
  if (s.phase === 'uebergabe') return <div className="handkarten" />
  const hand = s.players[s.aktiv].hand
  return (
    <div className="handkarten" aria-label="Regierungskontakte">
      {hand.map((id, i) => {
        const info = CARD_INFO[id]
        const spielbar = karteSpielbar(s, id).ok
        const dreh = (i - (hand.length - 1) / 2) * 4
        return (
          <button
            key={`${id}-${i}`}
            className={`karte ${karte === i ? 'gewaehlt' : ''} ${spielbar ? '' : 'matt'}`}
            style={{ '--dreh': `${dreh}deg`, '--anzahl': hand.length } as React.CSSProperties}
            disabled={Boolean(film)}
            onClick={() => spiel.waehleKarte(i)}
          >
            <span className="karte-name">{mitFugen(info.name)}</span>
            <span className="karte-stempel">{info.stempel}</span>
          </button>
        )
      })}
      {hand.length === 0 && <span className="keine-karten">Keine Beziehungen mehr. Eine Schicht ab 3 Runden bringt eine neue.</span>}
    </div>
  )
}

export function Fuss({ spiel, tipp, vorschauAn, onVorschau, onZeig, onLog }: {
  spiel: Spiel
  tipp: Tipp | null
  vorschauAn: boolean
  onVorschau: (an: boolean) => void
  /** Vorschau nur, solange die Maus auf „Runde beenden“ liegt. */
  onZeig: (an: boolean) => void
  onLog: () => void
}) {
  const s = spiel.s as GameState
  const muss = mussUebergeben(s)
  const darf = darfUebergeben(s)
  const film = Boolean(spiel.film)
  const leer = s.mechanics.handgriffLimit && s.handgriffe <= 0 && !muss
  return (
    <footer className="fuss">
      <Handkarten spiel={spiel} />
      <div className="mitte">
        <Ansage spiel={spiel} tipp={tipp} vorschauAn={vorschauAn} onVorschau={onVorschau} onLog={onLog} />
        <div className="werkzeug">
          <Handgriffe s={s} />
          <button className="textknopf zurueck" onClick={spiel.zurueck} disabled={!spiel.kannZurueck}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" transform="translate(0 -1.5)" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Rückgängig
          </button>
        </div>
      </div>
      <div className="hebel">
        <button className={`knopf uebergabe ${tipp?.knopf === 'uebergabe' ? 'zeigt' : ''} ${muss ? 'haupt' : ''} ${darf.ok ? '' : 'matt'}`} disabled={film} onClick={spiel.uebergib}>
          Schicht übergeben
        </button>
        <button
          className={`knopf rund ${muss ? 'matt' : ''} ${(tipp?.knopf === 'runde' || leer) && !film ? 'zeigt' : ''}`}
          disabled={film}
          onClick={spiel.beendeRunde}
          onMouseEnter={() => onZeig(true)}
          onMouseLeave={() => onZeig(false)}
        >
          Runde beenden
        </button>
      </div>
    </footer>
  )
}
