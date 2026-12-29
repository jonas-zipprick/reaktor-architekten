import { useMemo, useRef, useState } from 'react'
import { BOT_ARTEN, type BotArt } from '../game/bots.ts'
import { DEFAULT_BALANCE, abweichung, mergeBalance } from '../game/config.ts'
import { balanceFuer, SZENARIO_NAME } from '../game/partie.ts'
import { fasseZusammen, spielePartie, type PartieErgebnis } from '../game/report.ts'
import { alsPartie, ladeStaende, sichereStaende, werkseinstellung, type Einstellungen, type Spielstand } from '../game/storage.ts'
import type { Balance, GameState, Szenario } from '../game/types.ts'
import { Blatt } from './Blaetter.tsx'
import { OHNE_SPEICHERN } from './eingabe.ts'
import type { Spiel } from './useSpiel.ts'

type Reiter = 'werte' | 'staende' | 'bericht'

const REITER: [Reiter, string][] = [
  ['werte', 'Werte'],
  ['staende', 'Spielstände'],
  ['bericht', 'Playtest'],
]

const WERTE: Record<keyof Balance, string> = {
  handgriffe: 'Handgriffe je Runde',
  frischeRunden: 'Runden ohne Müdigkeit',
  minHandgriffe: 'Mindestens so viele Handgriffe',
  mindestRunden: 'Mindestrunden je Schicht',
  uran: 'Uran zu Beginn',
  staebe: 'Kontrollstäbe zu Beginn',
  frequenzNetz: 'Frequenzwürfel zu Beginn',
  frequenzVorrat: 'Frequenzwürfel im Vorrat',
  minWert: 'Kleinster Würfelwert',
  maxWert: 'Größter Würfelwert',
  angleichSchwelle: 'Angleichung ab Unterschied',
  angleichMenge: 'Übertragene Punkte',
  uranSchub: 'Uranverstärkung',
  uranKuehlung: 'Uranabkühlung ohne Impuls und ohne Stabverbindung',
  brennstoffTeiler: 'Impulse je Brennstoff',
  turbinenLeistung: 'Turbinenleistung',
  verbraucherKosten: 'Frequenzpunkte je Verbraucher',
  zerstoerungUnten: 'Verbraucher zerstört bei Frequenz bis',
  zerstoerungOben: 'Verbraucher zerstört bei Frequenz ab',
  umweltGrenze: 'Umweltgrenze',
  maxVerbraucher: 'Höchstens Verbraucher auf dem Brett',
  verbraucherStart: 'Verbraucher zu Beginn',
  verbraucherVorrat: 'Verbraucher im Vorrat',
  startVerbraucher: 'Augenzahl der Verbraucher zu Beginn',
  brennstoff: 'Brennstoff',
  schadenGrenze: 'Kernschmelze beim Schadensmarker',
  flussStart: 'Schwarze Chips im Fluss zu Beginn',
  startkapital: 'Startkapital',
  kernschmelzProzent: 'Kernschmelze kostet Vermögen in %',
}

function Zahl({ wert, onWert, label }: { wert: number; onWert: (n: number) => void; label: string }) {
  const [entwurf, setEntwurf] = useState<string | null>(null)
  return (
    <span className="zahl">
      <button onClick={() => onWert(wert - 1)} aria-label={`${label} verringern`}>
        −
      </button>
      <input
        {...OHNE_SPEICHERN}
        type="number"
        inputMode="numeric"
        value={entwurf ?? wert}
        aria-label={label}
        onChange={(e) => {
          setEntwurf(e.target.value)
          if (e.target.value.trim() !== '' && Number.isFinite(Number(e.target.value))) onWert(Math.round(Number(e.target.value)))
        }}
        onBlur={() => setEntwurf(null)}
      />
      <button onClick={() => onWert(wert + 1)} aria-label={`${label} erhöhen`}>
        +
      </button>
    </span>
  )
}

export function Buero({ spiel, einst, setEinst, onZu, onSeed }: {
  spiel: Spiel
  einst: Einstellungen
  setEinst: (e: Einstellungen) => void
  onZu: () => void
  onSeed: (seed: string, szenario: Szenario) => void
}) {
  const [reiter, setReiter] = useState<Reiter>('werte')
  const [notiz, setNotiz] = useState('')
  return (
    <Blatt titel="Konstruktionsbüro" onZu={onZu} breit>
      <div className="reiter" role="tablist">
        {REITER.map(([id, name]) => (
          <button
            key={id}
            role="tab"
            aria-selected={reiter === id}
            className={reiter === id ? 'an' : ''}
            onClick={() => {
              setReiter(id)
              setNotiz('')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {notiz && (
        <p className="notiz" role="status">
          {notiz}
        </p>
      )}
      {reiter === 'werte' && <Werte einst={einst} setEinst={setEinst} spiel={spiel} sag={setNotiz} />}
      {reiter === 'staende' && <Staende spiel={spiel} onSeed={onSeed} sag={setNotiz} />}
      {reiter === 'bericht' && <Bericht spiel={spiel} einst={einst} sag={setNotiz} />}
    </Blatt>
  )
}

function Werte({ einst, setEinst, spiel, sag }: { einst: Einstellungen; setEinst: (e: Einstellungen) => void; spiel: Spiel; sag: (t: string) => void }) {
  const b = mergeBalance(einst.balance)
  const setze = (k: keyof Balance, v: number) => setEinst({ ...einst, balance: abweichung({ ...b, [k]: Math.max(0, v) }) })
  const s = spiel.s
  return (
    <>
      <p>Die Werte gelten für jede neue Partie. Lehranlage und Zweite Anlage haben weniger Uran, Stäbe und Brennstoff, solange hier nichts anderes steht.</p>
      <div className="wertetabelle">
        {(Object.keys(WERTE) as (keyof Balance)[]).map((k) => (
          <label key={k} className={b[k] !== DEFAULT_BALANCE[k] ? 'anders' : ''}>
            <span>{WERTE[k]}</span>
            <Zahl wert={b[k]} onWert={(v) => setze(k, v)} label={WERTE[k]} />
          </label>
        ))}
      </div>
      <div className="reihe">
        <button
          className="knopf leise"
          onClick={() => {
            setEinst({ ...einst, balance: werkseinstellung() })
            sag('Werkseinstellung.')
          }}
        >
          Werkseinstellung
        </button>
        <button
          className="knopf"
          disabled={!s}
          onClick={() => {
            if (!s) return
            spiel.aendere({ ...s, balance: balanceFuer(s.szenario, einst.balance) })
            sag('Die laufende Partie nutzt jetzt diese Werte.')
          }}
        >
          Auf laufende Partie anwenden
        </button>
      </div>
    </>
  )
}

function herunterladen(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Staende({ spiel, onSeed, sag }: { spiel: Spiel; onSeed: (seed: string, szenario: Szenario) => void; sag: (t: string) => void }) {
  const [liste, setListe] = useState<Spielstand[]>(ladeStaende)
  const [seed, setSeed] = useState(spiel.s?.seed ?? '')
  const datei = useRef<HTMLInputElement>(null)
  const s = spiel.s
  const speichere = (next: Spielstand[]) => {
    setListe(next)
    sag(sichereStaende(next) ? 'Gespeichert.' : 'Der Browser lässt kein Speichern zu.')
  }
  const importiere = async (f: File) => {
    try {
      const p = alsPartie(JSON.parse(await f.text()))
      if (!p) {
        sag('Diese Datei ist kein Spielstand dieser Fassung.')
        return
      }
      spiel.lade(p)
      sag('Spielstand geladen.')
    } catch {
      sag('Diese Datei lässt sich nicht lesen.')
    }
  }
  return (
    <>
      <h3>Seed</h3>
      <div className="reihe">
        <input {...OHNE_SPEICHERN} type="text" value={seed} onChange={(e) => setSeed(e.target.value)} aria-label="Seed" className="listenfeld" />
        <button className="knopf" disabled={!seed.trim()} onClick={() => onSeed(seed.trim(), 'zufall')}>
          Fünfjahresplan bauen
        </button>
        <button className="knopf leise" disabled={!seed.trim()} onClick={() => onSeed(seed.trim(), 'zweite')}>
          Zweite Anlage
        </button>
        <button className="knopf leise" disabled={!seed.trim()} onClick={() => onSeed(seed.trim(), 'lehre')}>
          Lehranlage bauen
        </button>
      </div>
      <h3>Spielstände</h3>
      <div className="reihe">
        <button className="knopf" disabled={!s} onClick={() => s && speichere([{ name: `${s.seed}, Runde ${s.runde}`, wann: Date.now(), state: s }, ...liste])}>
          Jetzigen Stand sichern
        </button>
        <button className="knopf leise" disabled={!spiel.kannRundeZurueck} onClick={spiel.rundeZurueck}>
          Eine Runde zurück
        </button>
        <button className="knopf leise" disabled={!s} onClick={() => s && herunterladen(`reaktor-${s.seed}-runde-${s.runde}.json`, JSON.stringify(s))}>
          Als Datei exportieren
        </button>
        <button className="knopf leise" onClick={() => datei.current?.click()}>
          Datei importieren
        </button>
        <input
          ref={datei}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importiere(f)
            e.target.value = ''
          }}
        />
      </div>
      <ul className="staende">
        {liste.map((x, i) => (
          <li key={x.wann + x.name}>
            <span>
              <b>{x.name}</b> {new Date(x.wann).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            <button
              className="textknopf"
              onClick={() => {
                spiel.lade(x.state)
                sag(`${x.name} geladen.`)
              }}
            >
              Laden
            </button>
            <button className="textknopf" onClick={() => speichere(liste.filter((_, j) => j !== i))}>
              Löschen
            </button>
          </li>
        ))}
        {liste.length === 0 && <li>Noch keine gesicherten Stände.</li>}
      </ul>
    </>
  )
}

function berichtText(s: GameState): string {
  const st = s.stats
  const zeichen = (p: number) => {
    const z = s.plaetze[p]
    if (!z) return s.brett.kern[p] ? '*' : '.'
    if (z.teil === 'netz') return `N${z.wert}`
    return { wasser: 'w', uran: 'U', elektrizitaet: 'e', stab: 'S', schwarz: 'x' }[z.teil] + (z.wert || '') + (z.verseucht ? 'g' : '')
  }
  const brett = Array.from({ length: s.brett.hoehe }, (_, r) => (r % 2 ? '  ' : '') + Array.from({ length: s.brett.breite }, (_, c) => zeichen(r * s.brett.breite + c).padEnd(4)).join(''))
  const abw = abweichung(s.balance)
  const zeilen = [
    'Playtest-Bericht Reaktor-Architekten',
    `Seed ${s.seed}, ${SZENARIO_NAME[s.szenario]}, Runde ${s.runde}, Schicht ${s.schicht}`,
    `Spieler: ${s.players.map((p) => `${p.name} ${p.rubel} Rubel (${p.runden} Runden, ${p.strom} Strom)`).join('; ')}`,
    `Schichtkasse ${s.schichtkasse}, Schadensmarker ${s.schaden} von ${s.balance.schadenGrenze}`,
    s.ende ? `Ende: ${s.ende.art}, am Schalter ${s.ende.spieler}, verloren ${s.ende.verloren}, Strafe ${s.ende.strafe}` : 'Partie läuft',
    '',
    `Am Netz ab Runde ${st.anfahrRunde || '-'}, Lieferungen ${st.lieferungen}, Strom ${st.strom}`,
    `Brennstoff ${st.abbrand} von ${s.balance.brennstoff} verbraucht, zerstörte Verbraucher ${st.zerstoert}, verseucht ${st.verseucht}`,
    `Schichten: ${st.schichtBuch.map((b) => `${b.spieler} ${b.runden}R ${b.rubel} Rubel`).join(', ') || 'noch keine'}`,
    `Teile: ${s.brett.teile.map((t) => `${t.id}/${t.seite}`).join(' ')}`,
    ...brett,
    `Kiste ${s.kiste.uran} Uran ${s.kiste.stab} Stäbe, Fluss ${s.fluss.schwarz} schwarz ${s.fluss.gruen} grün`,
    `Abweichungen: ${Object.entries(abw).map(([k, v]) => `${k} ${v}`).join(', ') || 'keine'}`,
    '',
    'Schichtbuch, letzte Einträge:',
    ...s.log.slice(-40).map((l) => `R${l.runde} ${l.text}`),
  ]
  return zeilen.join('\n')
}

const BOT_NAME: Record<BotArt, string> = { vorsichtig: 'Vorsichtig', gierig: 'Gierig', wechselnd: 'Wechselnd', planlos: 'Planlos' }

function Bericht({ spiel, einst, sag }: { spiel: Spiel; einst: Einstellungen; sag: (t: string) => void }) {
  const s = spiel.s
  const text = useMemo(() => (s ? berichtText(s) : 'Noch keine Partie.'), [s])
  const [szenario, setSzenario] = useState<Szenario>('zufall')
  const [lauf, setLauf] = useState<{ fertig: number; soll: number; ergebnisse: PartieErgebnis[] } | null>(null)
  const stopp = useRef(false)
  const starte = (jeArt: number) => {
    stopp.current = false
    const auftraege = BOT_ARTEN.flatMap((art) => Array.from({ length: jeArt }, (_, i) => ({ art, seed: `auto-${i}` })))
    const ergebnisse: PartieErgebnis[] = []
    const tick = () => {
      const a = auftraege[ergebnisse.length]
      if (!a || stopp.current) return
      ergebnisse.push(spielePartie({ seed: a.seed, szenario, arten: [a.art], balance: einst.balance }))
      setLauf({ fertig: ergebnisse.length, soll: auftraege.length, ergebnisse: ergebnisse.slice() })
      setTimeout(tick, 0)
    }
    setLauf({ fertig: 0, soll: auftraege.length, ergebnisse: [] })
    setTimeout(tick, 0)
  }
  return (
    <>
      <h3>Diese Partie</h3>
      <textarea {...OHNE_SPEICHERN} readOnly value={text} rows={12} className="bericht" aria-label="Playtest-Bericht" />
      <div className="reihe">
        <button
          className="knopf"
          disabled={!s}
          onClick={() => {
            navigator.clipboard?.writeText(text).then(
              () => sag('Bericht kopiert.'),
              () => sag('Kopieren ging nicht. Der Text lässt sich im Feld markieren.'),
            )
          }}
        >
          Kopieren
        </button>
        <button className="knopf leise" disabled={!s} onClick={() => s && herunterladen(`playtest-${s.seed}.txt`, text)}>
          Als Datei
        </button>
      </div>
      <h3>Automatische Partien</h3>
      <p>Vier Spielweisen spielen mit den eingestellten Werten allein gegen die Anlage. Das dauert eine Weile.</p>
      <div className="reihe">
        <select value={szenario} onChange={(e) => setSzenario(e.target.value as Szenario)} aria-label="Anlage">
          <option value="zufall">Fünfjahresplan</option>
          <option value="zweite">Zweite Anlage</option>
          <option value="lehre">Lehranlage</option>
        </select>
        <button className="knopf" onClick={() => starte(5)}>
          20 Partien
        </button>
        <button className="knopf leise" onClick={() => starte(20)}>
          80 Partien
        </button>
        {lauf && lauf.fertig < lauf.soll && (
          <button className="textknopf" onClick={() => (stopp.current = true)}>
            Anhalten bei {lauf.fertig} von {lauf.soll}
          </button>
        )}
      </div>
      {lauf && lauf.fertig > 0 && (
        <div className="tabelle">
          <table>
            <thead>
              <tr>
                <th>Spielweise</th>
                <th>Runden</th>
                <th>Rubel</th>
                <th>Am Netz ab</th>
                <th>Nie am Netz</th>
                <th>Schicht</th>
                <th>Häufigstes Ende</th>
              </tr>
            </thead>
            <tbody>
              {BOT_ARTEN.map((art) => {
                const ps = lauf.ergebnisse.filter((e) => e.arten[0] === art)
                if (ps.length === 0) return null
                const z = fasseZusammen(ps)
                return (
                  <tr key={art}>
                    <td>{BOT_NAME[art]}</td>
                    <td>
                      {z.rundenMedian} ({z.runden10} bis {z.runden90})
                    </td>
                    <td>{z.rubelMedian}</td>
                    <td>{z.anfahrMedian ? `Runde ${z.anfahrMedian}` : '-'}</td>
                    <td>{Math.round(z.nichtAngefahren * 100)} %</td>
                    <td>{z.schichtlaenge.toFixed(1)}</td>
                    <td>{Object.entries(z.ursachen).sort((a, b) => b[1] - a[1])[0]?.[0]}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
