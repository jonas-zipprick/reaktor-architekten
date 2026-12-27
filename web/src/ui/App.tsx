import { useCallback, useEffect, useMemo, useState } from 'react'
import { meldeLage, standText, zurueckAnDenTisch } from '../aktualitaet.ts'
import type { Szenario } from '../game/ablauf.ts'
import { ladeEinstellungen, ladePartie, raeumeAltesAuf, sichereEinstellungen, type Einstellungen } from '../game/storage.ts'
import { Blatt, Ende, FeldBlatt, Lieferschein, Regelheft, Schichtbuch, Uebergabe } from './Blaetter.tsx'
import { Brett, famZwischen } from './Brett.tsx'
import { Buero } from './Buero.tsx'
import { tipp as naechsterTipp } from './einfuehrung.ts'
import { Fuss, Kopf } from './Leisten.tsx'
import { StartBild, zufallsSeed } from './Start.tsx'
import { stelleTon } from './ton.ts'
import { useSpiel } from './useSpiel.ts'

type Offen = null | 'lieferung' | 'menue' | 'regeln' | 'buero' | 'log' | { feld: string }

const TEMPO: [Einstellungen['tempo'], string][] = [
  ['ruhig', 'Ruhig'],
  ['flott', 'Flott'],
  ['aus', 'Aus'],
]

export function App() {
  const [einst, setEinstRoh] = useState<Einstellungen>(() => {
    raeumeAltesAuf()
    const e = ladeEinstellungen()
    stelleTon(e.ton)
    return e
  })
  const setEinst = useCallback((e: Einstellungen) => {
    setEinstRoh(e)
    sichereEinstellungen(e)
    stelleTon(e.ton)
  }, [])
  const [anfang] = useState(ladePartie)
  const spiel = useSpiel(anfang, einst, setEinst)
  const [amTisch, setAmTisch] = useState(zurueckAnDenTisch)
  const [offen, setOffen] = useState<Offen>(null)
  const [vorschauAn, setVorschauAn] = useState(false)
  const [zeigt, setZeigt] = useState(false)
  const { s, zeige, film, gefahr } = spiel
  useEffect(() => meldeLage({ amTisch, beschaeftigt: Boolean(film) }), [amTisch, film])

  const beginne = (szenario: Szenario, spieler: string[], seed: string) => {
    setEinst({ ...einst, namen: spieler })
    spiel.beginne({ szenario, spieler, seed, balance: einst.balance, mechanics: einst.mechanics })
    setAmTisch(true)
    setOffen(szenario === 'zufall' ? 'lieferung' : null)
    setVorschauAn(false)
  }

  const lehrt = Boolean(s && s.szenario === 'lehre' && !einst.einfuehrungFertig && s.phase === 'spiel')
  const tipp = useMemo(() => (lehrt && s && !film ? naechsterTipp(s, gefahr) : null), [lehrt, s, film, gefahr])

  const { hand, karte, weiter, legZurueck, zurueck, beendeRunde } = spiel
  useEffect(() => {
    if (!amTisch) return
    const taste = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return
      if (e.key === 'Escape') {
        if (offen) setOffen(null)
        else if (hand || karte !== null) legZurueck()
        return
      }
      if (offen) return
      if (film && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        weiter()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        zurueck()
      } else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) beendeRunde()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [amTisch, offen, hand, karte, film, weiter, legZurueck, zurueck, beendeRunde])

  const zu = () => setOffen(null)
  const blaetter = (
    <>
      {offen === 'regeln' && <Regelheft s={amTisch ? s : null} onZu={zu} />}
      {offen === 'lieferung' && s && <Lieferschein s={s} onZu={zu} />}
      {offen === 'log' && s && <Schichtbuch s={s} onZu={zu} />}
      {offen === 'buero' && (
        <Buero
          spiel={spiel}
          einst={einst}
          setEinst={setEinst}
          onZu={zu}
          onSeed={(seed, szenario) => beginne(szenario, s?.players.map((p) => p.name) ?? einst.namen, seed)}
        />
      )}
      {offen && typeof offen === 'object' && s && <FeldBlatt s={s} id={offen.feld} onZu={zu} />}
      {offen === 'menue' && (
        <Blatt titel="Menü" onZu={zu}>
          <div className="menue">
            <button className="knopf" onClick={() => setOffen('regeln')}>
              Regelheft
            </button>
            <button className="knopf" onClick={() => setOffen('log')}>
              Schichtbuch
            </button>
            <button
              className="knopf"
              onClick={() => {
                setOffen(null)
                setAmTisch(false)
              }}
            >
              Neue Partie
            </button>
            <button
              className="knopf leise"
              onClick={() => {
                setOffen(null)
                spiel.beendePartie()
              }}
            >
              Werk stilllegen und abrechnen
            </button>
            <fieldset className="wahl klein">
              <legend>Animation</legend>
              {TEMPO.map(([id, name]) => (
                <label key={id} className={einst.tempo === id ? 'an' : ''}>
                  <input type="radio" name="tempo" checked={einst.tempo === id} onChange={() => setEinst({ ...einst, tempo: id })} />
                  {name}
                </label>
              ))}
            </fieldset>
            <label className="haken">
              <input type="checkbox" checked={einst.ton} onChange={(e) => setEinst({ ...einst, ton: e.target.checked })} />
              Töne
            </label>
            {s?.szenario === 'lehre' && (
              <label className="haken">
                <input type="checkbox" checked={!einst.einfuehrungFertig} onChange={(e) => setEinst({ ...einst, einfuehrungFertig: !e.target.checked })} />
                Wassili erklärt
              </label>
            )}
            <button className="textknopf" onClick={() => setOffen('buero')}>
              Konstruktionsbüro
            </button>
            <p className="stand">{standText()}</p>
          </div>
        </Blatt>
      )}
    </>
  )

  if (!amTisch || !s || !zeige) {
    return (
      <>
        <StartBild
          offen={s}
          namen={einst.namen}
          erstes={!einst.einfuehrungFertig}
          onWeiter={() => setAmTisch(true)}
          onNeu={beginne}
          onRegeln={() => setOffen('regeln')}
          onBuero={() => setOffen('buero')}
        />
        {blaetter}
      </>
    )
  }

  if (s.phase === 'ende' && s.ende && !film) {
    return (
      <>
        <Ende
          spiel={spiel}
          onStart={() => setAmTisch(false)}
          onNochmal={(gleich) => beginne(s.szenario as Szenario, s.players.map((p) => p.name), gleich ? s.seed : zufallsSeed())}
        />
        {blaetter}
      </>
    )
  }

  const kopfstand = film ? zeige : s
  return (
    <div className={`tisch ${gefahr >= 0.34 && !film ? 'alarm' : ''} ${film?.steps[film.i]?.titel === 'Kernschmelze' ? 'schmilzt' : ''}`}>
      <Kopf s={kopfstand} onMenue={() => setOffen('menue')} />
      <Brett spiel={spiel} zeige={zeige} onInfo={(id) => setOffen({ feld: id })} zeigt={{ von: tipp?.von, nach: tipp?.nach, n: tipp?.n, platz: tipp?.platz, fam: tipp?.von && tipp.nach && s ? famZwischen(s, tipp.von, tipp.nach) ?? undefined : undefined }} vorschauAn={vorschauAn || zeigt} />
      <Fuss spiel={spiel} tipp={tipp} vorschauAn={vorschauAn} onVorschau={setVorschauAn} onZeig={setZeigt} onLog={() => setOffen('log')} />
      {s.phase === 'uebergabe' && !film && <Uebergabe s={s} onAntritt={spiel.antritt} />}
      {blaetter}
    </div>
  )
}
