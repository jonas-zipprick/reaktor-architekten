import { useMemo, useRef, useState } from 'react'
import { freieId, neuesFeld, sortiere } from '../game/ablauf.ts'
import { benennen, bedarfJetzt, karteZahl } from '../game/anlage.ts'
import { BOT_ARTEN, type BotArt } from '../game/bots.ts'
import { DEFAULT_BALANCE, DEFAULT_MECHANICS, mergeBalance, mergeMechanics } from '../game/config.ts'
import { ALLE_KARTEN, CARD_INFO } from '../game/karten.ts'
import { fasseZusammen, spielePartie, type PartieErgebnis } from '../game/report.ts'
import { risiko } from '../game/risiko.ts'
import { alsPartie, ladeStaende, sichereStaende, werkseinstellung, type Einstellungen, type Spielstand } from '../game/storage.ts'
import { ALLE, EXTRAS, KERN, TILE_INFO } from '../game/tiles.ts'
import type { Balance, CardId, Chip, GameState, Mechanics, TileKind } from '../game/types.ts'
import { gleicheWuerfe } from '../game/wasser.ts'
import { Blatt } from './Blaetter.tsx'
import { CHIP_NAME } from './Chip.tsx'
import { OHNE_SPEICHERN } from './eingabe.ts'
import type { Spiel } from './useSpiel.ts'

type Reiter = 'werte' | 'mechanik' | 'zustand' | 'staende' | 'bericht'

const REITER: [Reiter, string][] = [
  ['werte', 'Werte'],
  ['mechanik', 'Mechaniken'],
  ['zustand', 'Zustand'],
  ['staende', 'Spielstände'],
  ['bericht', 'Playtest'],
]

const WERTE: Partial<Record<keyof Balance, string>> = {
  handgriffe: 'Handgriffe je Runde',
  handgroesse: 'Chips je Handgriff',
  frischeRunden: 'Runden ohne Müdigkeit',
  minHandgriffe: 'Mindestens so viele Handgriffe',
  mindestRunden: 'Mindestrunden je Schicht',
  kammerUran: 'Uranplätze der Kammer',
  lagerUran: 'Uran im Zwischenlager',
  stabStart: 'Absorption je Kontrollstab',
  kammerWasser: 'Wasserplätze der Kammer',
  syncDrehzahl: 'Passende Drehzahl',
  sicherBisDrehzahl: 'Sicher bis Drehzahl',
  maxDrehzahl: 'Höchste Drehzahl',
  auslauf: 'Auslauf ohne Dampf',
  spannungsgrenze: 'Spannungsgrenze',
  ueberspannungSchaden: 'Schaden bei Überspannung',
  blackoutStrafe: 'Strafe je Blackout',
  maxBlackouts: 'Ende nach so vielen Blackouts (0: nie)',
  punktlandung: 'Prämie bei Spannung 0',
  anfahrPraemie: 'Anfahrprämie',
  rubelProStrom: 'Rubel je Strom',
  kernschmelzProzent: 'Kernschmelze kostet Vermögen in %',
  abbrandKarten: 'Karten „Abbrand“',
  ruheKarten: 'Karten „Ruhige Nacht“',
  zwischenfallKarten: 'Karten „Zwischenfall“',
  bedarfProKammer: 'Mehr Bedarf je weitere Kammer',
  bedarfZuwachs: 'Mehr Bedarf je Durchlauf',
  bedarfMaxZuwachs: 'Bedarfszuwachs höchstens',
  flussStart: 'Dreck im Fluss zu Beginn',
  flussStrafeJe: 'Strafe je so viele Chips im Fluss',
  flussAbtrieb: 'Treibt je Runde ab',
  trockenWaerme: 'Mehr Wärme bei Trockenlauf',
  nachwaerme: 'Nachwärme',
  kartenStart: 'Beziehungen zu Beginn',
  kartenMax: 'Beziehungen höchstens',
  kartenProSchicht: 'Beziehungen je langer Schicht',
  startkapital: 'Startkapital',
  zusatzfelder: 'Gezogene Zusatzfelder',
}

const MECHANIK: Record<keyof Mechanics, [string, string]> = {
  alterung: ['Alterung', 'Am Rundenende werden Verschleißkarten gezogen.'],
  bedarf: ['Bedarf und Spannung', 'Das Netz verlangt jede Runde eine bestimmte Menge Strom.'],
  kontakte: ['Regierungskontakte', 'Handkarten im Spiel. Gilt ab der nächsten Partie.'],
  befehl: ['Anruf aus dem Ministerium', 'Früher lud das Ministerium nach einem Blackout. Die Kammer lädt der Spieler selbst.'],
  muedigkeit: ['Müdigkeit', 'Ab der vierten Runde einer Schicht gibt es weniger Handgriffe.'],
  strahlung: ['Strahlendes Wasser', 'Kammerwasser strahlt und verseucht den Fluss.'],
  schmutz: ['Schmutziges Wasser', 'Dreck aus dem Fluss wird zu Kesselstein.'],
  abbrand: ['Abbrand', 'Eigene Karten heben den Balken um 1 zusätzlich.'],
  trockenlauf: ['Dampfblaseneffekt', 'Früher machte eine trockene Kammer zusätzliche Wärme. Die Hitze ist jetzt der Balkenstand.'],
  nachwaerme: ['Nachzerfallswärme', 'Früher ließ das letzte Uran Wärme zurück. Ohne Uran fällt der Balken jetzt auf 0.'],
  ueberdrehzahl: ['Überdrehzahl', 'Die Turbine nimmt über der sicheren Drehzahl Schaden.'],
  xenon: ['Verbrauchtes Uran', 'Früher lag Uran nach dem Schieben umgedreht. Uran wird nicht mehr umgedreht.'],
  handgriffLimit: ['Begrenzte Handgriffe', 'Aus: beliebig viele Bewegungen je Runde.'],
}

const CHIPS_FUER: Partial<Record<TileKind, Chip[]>> = {
  fluss: ['schwarz', 'gruen'],
  lager: ['uran'],
  kammer: ['uran', 'absorption', 'wasser', 'strahl', 'dampf', 'strahldampf', 'waerme', 'schwarz'],
  trommel: ['dampf', 'strahldampf', 'schwarz'],
  druck: ['dampf', 'strahldampf', 'schwarz'],
  bypass: ['dampf', 'strahldampf', 'schwarz'],
  sicherheit: ['dampf', 'strahldampf', 'schwarz'],
  entgaser: ['dampf', 'strahldampf', 'schwarz'],
  turbine: ['dreh', 'schwarz'],
  stab: ['absorption', 'schwarz'],
  kuehlturm: ['waerme', 'schwarz'],
  bremse: ['dreh', 'schwarz'],
  kondensator: ['wasser', 'strahl', 'schmutz', 'schwarz'],
  becken: ['wasser', 'strahl', 'schmutz', 'schwarz'],
  tauscher: ['wasser', 'strahl', 'schmutz', 'dampf', 'strahldampf', 'waerme', 'schwarz'],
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

/** Eigenes Eingabefeld, damit Zwischenstände beim Tippen nicht sofort verworfen werden. */
function Liste({ wert, onWert, label }: { wert: number[]; onWert: (n: number[]) => void; label: string }) {
  const [text, setText] = useState(wert.join(' '))
  return (
    <input
      {...OHNE_SPEICHERN}
      className="listenfeld"
      type="text"
      value={text}
      aria-label={label}
      onChange={(e) => {
        setText(e.target.value)
        const zahlen = e.target.value.split(/[\s,;]+/).filter(Boolean).map(Number)
        if (zahlen.length > 0 && zahlen.every((z) => Number.isInteger(z) && z >= 0)) onWert(zahlen)
      }}
    />
  )
}

export function Buero({ spiel, einst, setEinst, onZu, onSeed }: {
  spiel: Spiel
  einst: Einstellungen
  setEinst: (e: Einstellungen) => void
  onZu: () => void
  onSeed: (seed: string, szenario: 'lehre' | 'zufall') => void
}) {
  const [reiter, setReiter] = useState<Reiter>('werte')
  const [notiz, setNotiz] = useState('')
  const s = spiel.s
  return (
    <Blatt titel="Konstruktionsbüro" onZu={onZu} breit>
      <div className="reiter" role="tablist">
        {REITER.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={reiter === id} className={reiter === id ? 'an' : ''} onClick={() => {
              setReiter(id)
              setNotiz('')
            }}>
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
      {reiter === 'mechanik' && <Mechanik einst={einst} setEinst={setEinst} spiel={spiel} />}
      {reiter === 'zustand' && (s ? <Zustand s={s} spiel={spiel} /> : <p>Erst eine Partie beginnen.</p>)}
      {reiter === 'staende' && <Staende spiel={spiel} onSeed={onSeed} sag={setNotiz} />}
      {reiter === 'bericht' && <Bericht spiel={spiel} einst={einst} sag={setNotiz} />}
    </Blatt>
  )
}

function Werte({ einst, setEinst, spiel, sag }: { einst: Einstellungen; setEinst: (e: Einstellungen) => void; spiel: Spiel; sag: (t: string) => void }) {
  const b = einst.balance
  const [runde, setRunde] = useState(0)
  const setze = (next: Balance) => setEinst({ ...einst, balance: next })
  const geaendert = JSON.stringify(b) !== JSON.stringify(DEFAULT_BALANCE)
  return (
    <div key={runde}>
      <p>Gilt für neue Partien. Die laufende bekommt neue Werte nur auf Knopfdruck.</p>
      <div className="reihe">
        <button
          className="knopf"
          disabled={!spiel.s}
          onClick={() => {
            if (!spiel.s) return
            spiel.aendere({ ...spiel.s, balance: mergeBalance(b) })
            sag('Werte in die laufende Partie übernommen.')
          }}
        >
          In die laufende Partie übernehmen
        </button>
        <button
          className="knopf leise"
          disabled={!geaendert}
          onClick={() => {
            setze(werkseinstellung().balance)
            setRunde(runde + 1)
            sag('Zurück auf Werkseinstellung.')
          }}
        >
          Werkseinstellung
        </button>
      </div>
      <div className="wertetabelle">
        <label>
          <span>Verschleißkarten je Runde, je Stapeldurchlauf</span>
          <Liste label="Verschleißkarten je Stufe" wert={b.verschleissJeStufe} onWert={(v) => setze({ ...b, verschleissJeStufe: v })} />
        </label>
        <label>
          <span>Bedarfskarten</span>
          <Liste label="Bedarfskarten" wert={b.bedarfKarten} onWert={(v) => setze({ ...b, bedarfKarten: v })} />
        </label>
        {(Object.keys(WERTE) as (keyof Balance)[]).map((k) => (
          <label key={k} className={b[k] !== DEFAULT_BALANCE[k] ? 'anders' : ''}>
            <span>{WERTE[k]}</span>
            <Zahl label={WERTE[k] ?? k} wert={b[k] as number} onWert={(v) => setze({ ...b, [k]: Math.max(0, v) })} />
          </label>
        ))}
      </div>
      <h3>Plätze je Feld</h3>
      <div className="wertetabelle">
        {(Object.keys(b.plaetze) as (keyof Balance['plaetze'])[]).map((k) => (
          <label key={k} className={b.plaetze[k] !== DEFAULT_BALANCE.plaetze[k] ? 'anders' : ''}>
            <span>{TILE_INFO[k].name}</span>
            <Zahl label={`Plätze ${TILE_INFO[k].name}`} wert={b.plaetze[k]} onWert={(v) => setze({ ...b, plaetze: { ...b.plaetze, [k]: Math.max(1, Math.min(12, v)) } })} />
          </label>
        ))}
      </div>
      <h3>Vorrat im Ziehbeutel</h3>
      <div className="wertetabelle">
        {EXTRAS.map((k) => (
          <label key={k} className={b.vorrat[k] !== DEFAULT_BALANCE.vorrat[k] ? 'anders' : ''}>
            <span>{TILE_INFO[k].name}</span>
            <Zahl label={`Vorrat ${TILE_INFO[k].name}`} wert={b.vorrat[k] ?? 0} onWert={(v) => setze({ ...b, vorrat: { ...b.vorrat, [k]: Math.max(0, Math.min(8, v)) } })} />
          </label>
        ))}
      </div>
    </div>
  )
}

function Mechanik({ einst, setEinst, spiel }: { einst: Einstellungen; setEinst: (e: Einstellungen) => void; spiel: Spiel }) {
  return (
    <>
      <p>Schalter wirken sofort, auch in der laufenden Partie.</p>
      <ul className="schalter">
        {(Object.keys(MECHANIK) as (keyof Mechanics)[]).map((k) => (
          <li key={k}>
            <label>
              <input
                type="checkbox"
                checked={einst.mechanics[k]}
                onChange={(e) => {
                  const mechanics = { ...einst.mechanics, [k]: e.target.checked }
                  setEinst({ ...einst, mechanics })
                  if (spiel.s) spiel.aendere({ ...spiel.s, mechanics })
                }}
              />
              <span>
                <b>{MECHANIK[k][0]}</b> {MECHANIK[k][1]}
                {DEFAULT_MECHANICS[k] !== einst.mechanics[k] && <em> Geändert.</em>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </>
  )
}

function Zustand({ s, spiel }: { s: GameState; spiel: Spiel }) {
  const [neu, setNeu] = useState<TileKind>('bypass')
  const [karte, setKarte] = useState<CardId>('schwager')
  const aendere = (f: (next: GameState) => void) => {
    const next = structuredClone(s)
    f(next)
    spiel.aendere(next)
  }
  const werte: [string, number, (n: GameState, v: number) => void][] = [
    ['Handgriffe', s.handgriffe, (n, v) => (n.handgriffe = Math.max(0, v))],
    ['Spannung', s.spannung, (n, v) => (n.spannung = v)],
    ['Bedarf jetzt (Karte)', s.bedarf[0], (n, v) => (n.bedarf[0] = Math.max(0, v))],
    ['Bedarf danach (Karte)', s.bedarf[1], (n, v) => (n.bedarf[1] = Math.max(0, v))],
    ['Schichtkasse', s.schichtkasse, (n, v) => (n.schichtkasse = v)],
    ['Verschleißstufe', s.verschleissStufe, (n, v) => (n.verschleissStufe = Math.max(1, v))],
    ['Runden in dieser Schicht', s.rundenInSchicht, (n, v) => (n.rundenInSchicht = Math.max(0, v))],
  ]
  return (
    <>
      <div className="reihe">
        <button className="knopf" disabled={!spiel.kannRundeZurueck} onClick={spiel.rundeZurueck}>
          Eine Runde zurück
        </button>
        <button className="knopf leise" disabled={!spiel.kannZurueck} onClick={spiel.zurueck}>
          Letzte Änderung zurück
        </button>
      </div>
      <div className="wertetabelle">
        {werte.map(([name, wert, f]) => (
          <label key={name}>
            <span>{name}</span>
            <Zahl label={name} wert={wert} onWert={(v) => aendere((n) => f(n, v))} />
          </label>
        ))}
        {s.players.map((p, i) => (
          <label key={i}>
            <span>Rubel {p.name}</span>
            <Zahl label={`Rubel ${p.name}`} wert={p.rubel} onWert={(v) => aendere((n) => (n.players[i].rubel = v))} />
          </label>
        ))}
      </div>
      <h3>Beziehung auf die Hand</h3>
      <div className="reihe">
        <select value={karte} onChange={(e) => setKarte(e.target.value as CardId)} aria-label="Karte">
          {ALLE_KARTEN.map((c) => (
            <option key={c} value={c}>
              {CARD_INFO[c].name}
            </option>
          ))}
        </select>
        <button className="knopf" onClick={() => aendere((n) => n.players[n.aktiv].hand.push(karte))}>
          Geben
        </button>
      </div>
      <h3>Felder</h3>
      <div className="reihe">
        <select value={neu} onChange={(e) => setNeu(e.target.value as TileKind)} aria-label="Neues Feld">
          {ALLE.filter((k) => EXTRAS.includes(k)).map((k) => (
            <option key={k} value={k}>
              {TILE_INFO[k].name}
            </option>
          ))}
        </select>
        <button
          className="knopf"
          onClick={() =>
            aendere((n) => {
              const id = freieId(n, neu)
              n.tiles = sortiere([...n.tiles, neuesFeld(n, neu, id)])
              n.verschleissStapel.push(id)
              benennen(n.tiles)
            })
          }
        >
          Anbauen
        </button>
      </div>
      <ul className="feldwerte">
        {s.tiles.map((t) => (
          <li key={t.id}>
            <b>{t.name}</b>
            {(CHIPS_FUER[t.kind] ?? (t.kind === 'lager' || t.kind === 'netz' ? [] : ['schwarz' as Chip])).map((c) => (
              <span key={c} className="feldwert">
                {CHIP_NAME[c]}
                <Zahl
                  label={`${CHIP_NAME[c]} auf ${t.name}`}
                  wert={t.chips[c] ?? 0}
                  onWert={(v) =>
                    aendere((n) => {
                      const x = n.tiles.find((y) => y.id === t.id)
                      if (x) {
                        x.chips[c] = Math.max(0, Math.min(20, v))
                        gleicheWuerfe(x)
                      }
                    })
                  }
                />
              </span>
            ))}
            {(!KERN.includes(t.kind) || (t.kind === 'kammer' && s.tiles.filter((x) => x.kind === 'kammer').length > 1)) && (
              <button
                className="textknopf"
                onClick={() =>
                  aendere((n) => {
                    n.tiles = n.tiles.filter((x) => x.id !== t.id)
                    benennen(n.tiles)
                  })
                }
              >
                Abreißen
              </button>
            )}
          </li>
        ))}
      </ul>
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

function Staende({ spiel, onSeed, sag }: { spiel: Spiel; onSeed: (seed: string, szenario: 'lehre' | 'zufall') => void; sag: (t: string) => void }) {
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
          Zufallsanlage bauen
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

function abweichungen(b: Balance, m: Mechanics): string[] {
  const out: string[] = []
  for (const k of Object.keys(DEFAULT_BALANCE) as (keyof Balance)[]) {
    const a = JSON.stringify(b[k])
    const d = JSON.stringify(DEFAULT_BALANCE[k])
    if (a === d) continue
    if (k === 'plaetze' || k === 'vorrat') {
      const jetzt = b[k] as Record<string, number>
      const werk = DEFAULT_BALANCE[k] as Record<string, number>
      for (const x of Object.keys(werk)) if (jetzt[x] !== werk[x]) out.push(`${k === 'plaetze' ? 'Plätze' : 'Vorrat'} ${TILE_INFO[x as TileKind].name}: ${jetzt[x]} statt ${werk[x]}`)
    } else out.push(`${WERTE[k] ?? (k === 'bedarfKarten' ? 'Bedarfskarten' : 'Verschleißkarten je Durchlauf')}: ${a} statt ${d}`)
  }
  for (const k of Object.keys(DEFAULT_MECHANICS) as (keyof Mechanics)[]) if (m[k] !== DEFAULT_MECHANICS[k]) out.push(`${MECHANIK[k][0]}: ${m[k] ? 'an' : 'aus'}`)
  return out
}

function berichtText(s: GameState): string {
  const st = s.stats
  const zeilen = [
    'Playtest-Bericht Reaktor-Architekten',
    `Seed ${s.seed}, ${s.szenario === 'lehre' ? 'Lehranlage' : 'Zufallsanlage'}, Runde ${s.runde}, Schicht ${s.schicht}`,
    `Spieler: ${s.players.map((p) => `${p.name} ${p.rubel} Rubel (${p.runden} Runden, ${p.strom} Strom, ${p.reparaturen} Reparaturen)`).join('; ')}`,
    `Schichtkasse ${s.schichtkasse}, Spannung ${s.spannung}, Bedarf ${bedarfJetzt(s)}, Verschleißkarten je Runde ${karteZahl(s)}, Schmelzgefahr ${Math.round(risiko(s) * 100)} %`,
    s.ende ? `Ende: ${s.ende.art}, am Schalter ${s.ende.spieler}, verloren ${s.ende.verloren}, Strafe ${s.ende.strafe}` : 'Partie läuft',
    '',
    `Erste Synchronisation Runde ${st.anfahrRunde || '-'}, Synchronisationen ${st.synchronisationen}, davon unsauber ${st.fehlsyncs}`,
    `Strom ${st.strom}, verlangt ${st.bedarf}, Blackouts ${st.blackout}, Überspannungen ${st.ueberspannung}, Überdrehzahl ${st.ueberdrehzahl}, Überdruck ${st.ueberdruck}`,
    `Schwarze Chips ${st.schwarz}, Reparaturen ${st.reparaturen}, Flussstrafen ${st.flussStrafen}`,
    `Schichten: ${st.schichtBuch.map((b) => `${b.spieler} ${b.runden}R ${b.rubel} Rubel`).join(', ') || 'noch keine'}`,
    `Karten gespielt: ${Object.entries(st.karten).map(([k, v]) => `${CARD_INFO[k as CardId].name} ${v}`).join(', ') || 'keine'}`,
    `Nutzung: ${Object.entries(st.nutzung).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([k, v]) => `${TILE_INFO[k as TileKind].name} ${v}`).join(', ')}`,
    '',
    `Anlage: ${s.tiles.map((t) => `${t.name} [${Object.entries(t.chips).filter(([, v]) => v).map(([c, v]) => `${v} ${CHIP_NAME[c as Chip]}`).join(', ') || 'leer'}]`).join('; ')}`,
    `Abweichungen von der Werkseinstellung: ${abweichungen(s.balance, s.mechanics).join('; ') || 'keine'}`,
    '',
    'Schichtbuch, letzte Einträge:',
    ...s.log.slice(-40).map((l) => `R${l.runde} ${l.text}`),
  ]
  return zeilen.join('\n')
}

const BOT_NAME: Record<BotArt, string> = { vorsichtig: 'Vorsichtig', gierig: 'Gierig', wechselnd: 'Übergibt sofort', planlos: 'Planlos', repariert: 'Repariert zuerst' }

function Bericht({ spiel, einst, sag }: { spiel: Spiel; einst: Einstellungen; sag: (t: string) => void }) {
  const s = spiel.s
  const text = useMemo(() => (s ? berichtText(s) : 'Noch keine Partie.'), [s])
  const [szenario, setSzenario] = useState<'lehre' | 'zufall'>('zufall')
  const [lauf, setLauf] = useState<{ fertig: number; soll: number; ergebnisse: PartieErgebnis[] } | null>(null)
  const stopp = useRef(false)
  const starte = (jeArt: number) => {
    stopp.current = false
    const auftraege = BOT_ARTEN.flatMap((art) => Array.from({ length: jeArt }, (_, i) => ({ art, seed: `auto-${i}` })))
    const ergebnisse: PartieErgebnis[] = []
    const tick = () => {
      const a = auftraege[ergebnisse.length]
      if (!a || stopp.current) return
      ergebnisse.push(spielePartie({ seed: a.seed, szenario, arten: [a.art], balance: mergeBalance(einst.balance), mechanics: mergeMechanics(einst.mechanics) }))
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
      <p>Fünf Spielweisen spielen mit den eingestellten Werten allein gegen die Anlage.</p>
      <div className="reihe">
        <select value={szenario} onChange={(e) => setSzenario(e.target.value as 'lehre' | 'zufall')} aria-label="Anlage">
          <option value="zufall">Zufallsanlagen</option>
          <option value="lehre">Lehranlage</option>
        </select>
        <button className="knopf" onClick={() => starte(10)}>
          40 Partien
        </button>
        <button className="knopf leise" onClick={() => starte(40)}>
          160 Partien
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
