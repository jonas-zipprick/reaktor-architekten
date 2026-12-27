import { useEffect, useRef, type ReactNode } from 'react'
import { alle, feld, n } from '../game/anlage.ts'
import { risiko } from '../game/risiko.ts'
import { ALLE, TILE_INFO } from '../game/tiles.ts'
import type { Chip, GameState, LogEntry, TileKind } from '../game/types.ts'
import { BildSvg } from './Bild.tsx'
import { ChipSvg } from './Chip.tsx'
import { Rubel } from './Leisten.tsx'
import type { Spiel } from './useSpiel.ts'

export function Blatt({ titel, onZu, children, breit }: { titel: string; onZu: () => void; children: ReactNode; breit?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div
      className="schleier"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onZu()
      }}
    >
      <div ref={ref} tabIndex={-1} className={`blatt ${breit ? 'breit' : ''}`} role="dialog" aria-modal="true" aria-label={titel}>
        <div className="blatt-kopf">
          <h2>{titel}</h2>
          <button className="zu" onClick={onZu} aria-label="Schließen">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="blatt-inhalt">{children}</div>
      </div>
    </div>
  )
}

const LEGENDE: { chip: Chip | 'strom'; name: string; text: string }[] = [
  { chip: 'wasser', name: 'Wasser', text: 'Liegt immer als Würfel und zeigt 1. In der Kammer hebt jedes Uran daneben den Würfel um seine Augenzahl. Ab 2 ist er Dampf, höchstens 6.' },
  { chip: 'waerme', name: 'Wärme', text: 'Entsteht, wenn ein Würfel in der Kammer über 6 steigen würde, und belegt einen Platz. Hebt in der nächsten Runde Wasser daneben um 1. Findet sie keinen Platz, schmilzt der Kern.' },
  { chip: 'uran', name: 'Uran', text: 'Liegt als Würfel. Im Zwischenlager tut es nichts. Beim Hineinlegen in die Kammer wird 1, 2 oder 3 gewürfelt. Uran neben Uran steigt jede Runde um 1, sonst fällt es auf 1. Zurück darf es nur mit 1.' },
  { chip: 'absorption', name: 'Absorption', text: 'Liegt auf dem Kontrollstab oder auf einem Kammerplatz. Uran direkt daneben wird am Rundenende nicht gehoben.' },
  { chip: 'schwarz', name: 'Schaden', text: 'Nimmt auf jedem Feld einen Platz weg.' },
  { chip: 'dampf', name: 'Dampf', text: 'Wasser mit Wärme. Dreht die Turbine.' },
  { chip: 'strahl', name: 'Strahlendes Wasser', text: 'War in der Kammer. Im Fluss kostet es Strafe.' },
  { chip: 'schmutz', name: 'Schmutziges Wasser', text: 'Hinterlässt in der Kammer einen schwarzen Chip, sobald es kocht.' },
  { chip: 'strom', name: 'Elektrizität', text: 'Kommt von der gekoppelten Turbine. Jeder Chip ist 1 Strom und senkt die Drehzahl um 1.' },
]

export function Regelheft({ s, onZu }: { s: GameState | null; onZu: () => void }) {
  const da = new Set(s?.tiles.map((t) => t.kind))
  const felder = [...ALLE].filter((k) => k !== 'entgaser' && k !== 'generator').sort((a, b) => Number(da.has(b)) - Number(da.has(a)))
  return (
    <Blatt titel="Regelheft" onZu={onZu} breit>
      <section className="regeln-kurz">
        <p>
          <b>Ziel.</b> Alle bedienen nacheinander dasselbe Kraftwerk. Strom bringt Rubel. Wer am Schalter sitzt, wenn der Kern schmilzt, verliert die Schichtkasse und die Hälfte seines Vermögens. Danach gewinnt, wer am
          meisten hat.
        </p>
        <p>
          <b>Handgriffe.</b> Ein Handgriff trägt bis zu 3 gleiche Chips von einem Feld auf ein anderes. Du hast 6 je Runde. Ab der vierten Runde einer Schicht wird es weniger, aber nie unter 5. Übergeben darfst du nach der ersten Runde.
        </p>
        <p>
          <b>Kammer.</b> Zehn Plätze im Sechseck. Tipp einen Chip an, dann den Platz, auf den er soll. Neues Uran wird beim Hineinlegen gewürfelt: 1, 2 oder 3. Es zählt, was neben welchem Uran liegt. Zurück ins Zwischenlager darf nur Uran, das 1 zeigt.
        </p>
        <p>
          <b>Plätze.</b> Schwarze Chips nehmen Plätze weg. Sind alle schwarz, ist das Feld kaputt. In die Kammer geht niemand hinein. Findet dort Wärme keinen freien Platz, schmilzt der Kern.
        </p>
        <p>
          <b>Anfahren.</b> Jeder frische Dampf dreht die Turbine um 1 hoch. Ab Drehzahl 8 schiebst du den Kopplungsregler auf der Turbine. Dann nimmst du Elektrizitätschips, jeder senkt die Drehzahl um 1, und trägst sie zum Netz. Jeder Chip ist 1 Strom und 1 Rubel.
        </p>
      </section>
      <h3>Das passiert am Rundenende</h3>
      <ol className="ablauf">
        <li>
          <b>Turbine.</b> Frischer Dampf dreht die Turbine um 1 hoch. Der Würfel zeigt dann 1 weniger, aus 2 wird 1. Ein Würfel mit 1 ist wieder Wasser und liegt auf der Turbine. Dieses Wasser trägst du selbst fort. Gekoppelt nimmst du Elektrizitätschips und trägst sie zum Netz.
        </li>
        <li>
          <b>Kondensator.</b> Dampf, den du hineingetragen hast, behält beim Ablegen seine Zahl. Jetzt senkt der Kondensator jeden Würfel um 1. Zeigt er 1, ist er wieder Wasser. Aus 3 wird 2, der Würfel bleibt Dampf bis zur nächsten Runde.
        </li>
        <li>
          <b>Kern.</b> Alles geht vom Stand vor dem Rundenende aus. Jedes Uran hebt jeden Wasser- und Dampfwürfel direkt daneben um seine Augenzahl und jedes Uran daneben um 1. Ab 2 ist Wasser Dampf, kein Würfel steigt über 6. Was darüber hinausgeht, wird Wärme auf dem nächsten freien Platz. Liegt Absorption neben einem Uran, wird es nicht gehoben. Uran, das nicht gehoben wurde, fällt auf 1. Liegende Wärme hebt Wasser daneben um 1 und ist verbraucht. Findet Wärme keinen Platz, schmilzt der Kern. Wärme und Wasser auf dem Wärmetauscher werden dort zu sauberem Dampf.
        </li>
        <li>
          <b>Netz.</b> Jeder Elektrizitätschip im Netz ist 1 Strom. Strom minus Bedarf verschiebt die Spannung. Über +5 fliegt das Werk aus dem Netz und die Turbine nimmt 2 schwarze Chips. Unter −5 ist Blackout: 5 Rubel Strafe, die Kopplung geht aus. Die Kammer lädst du selbst. Genau 0 bringt 2 Rubel extra.
        </li>
      </ol>
      <h3>Schicht übergeben</h3>
      <p>
        Nach mindestens einer Runde und vor dem ersten Handgriff. Erst dann gehört dir die Schichtkasse. Allein übernimmt Genosse Wassili für eine Runde, fasst nichts an und behält die Einnahmen.
      </p>
      <h3>Chips</h3>
      <ul className="legende">
        {LEGENDE.map((l) => (
          <li key={l.name}>
            <ChipSvg chip={l.chip} groesse={34} wurf={l.chip === 'wasser' ? 1 : l.chip === 'uran' ? 2 : l.chip === 'dampf' ? 2 : 0} />
            <span>
              <b>{l.name}</b> {l.text}
            </span>
          </li>
        ))}
      </ul>
      <h3>Felder{s ? ', zuerst die deiner Anlage' : ''}</h3>
      <ul className="felderliste">
        {felder.map((k) => (
          <FeldEintrag key={k} kind={k} fehlt={Boolean(s) && !da.has(k)} />
        ))}
      </ul>
    </Blatt>
  )
}

function FeldEintrag({ kind, fehlt }: { kind: TileKind; fehlt: boolean }) {
  const i = TILE_INFO[kind]
  return (
    <li className={fehlt ? 'fehlt' : ''}>
      <span className={`bildchen zone-${i.zone}`}>
        <BildSvg kind={kind} />
      </span>
      <span>
        <b>{i.name}</b> {i.regel} <em>{fehlt && i.ohne ? `Fehlt hier: ${i.ohne}` : i.schwarz}</em>
      </span>
    </li>
  )
}

/** Was am meisten wehtut, wenn es fehlt, zuerst. */
const WICHTIG: TileKind[] = ['stab', 'kondensator', 'becken', 'bypass', 'kuehlturm', 'endlager', 'werkstatt']

export function Lieferschein({ s, onZu }: { s: GameState; onZu: () => void }) {
  const fehlt = WICHTIG.filter((k) => alle(s, k).length === 0).slice(0, 4)
  const kammern = alle(s, 'kammer').length
  return (
    <Blatt titel="Lieferschein" onZu={onZu}>
      <p>
        {s.tiles.length} Felder geliefert, davon {kammern === 1 ? 'eine Kammer' : `${kammern} Kammern`}. {kammern > 1 && 'Eine genügt zum Anfahren. '}
        {fehlt.length > 0 ? 'Der Rest ist unterwegs, seit 1974:' : 'Es fehlt nichts. Das ist verdächtig.'}
      </p>
      <ul className="felderliste einspaltig">
        {fehlt.map((k) => (
          <li key={k}>
            <span className={`bildchen zone-${TILE_INFO[k].zone}`}>
              <BildSvg kind={k} />
            </span>
            <span>
              <b>{TILE_INFO[k].name} fehlt.</b> {TILE_INFO[k].ohne}
            </span>
          </li>
        ))}
      </ul>
      <button className="knopf haupt gross" onClick={onZu}>
        Empfang bestätigen
      </button>
    </Blatt>
  )
}

export function FeldBlatt({ s, id, onZu }: { s: GameState; id: string; onZu: () => void }) {
  const t = feld(s, id)
  if (!t) return null
  const i = TILE_INFO[t.kind]
  return (
    <Blatt titel={t.name} onZu={onZu}>
      <div className={`grossbild zone-${i.zone}`}>
        <BildSvg kind={t.kind} />
      </div>
      <p className="regel">{i.regel}</p>
      <p>
        <ChipSvg chip="schwarz" groesse={22} className="imtext" /> {i.schwarz}
      </p>
      {t.kind === 'kammer' && n(t, 'uran') > 0 && <p>Reparieren geht erst, wenn kein Uran mehr drin ist.</p>}
    </Blatt>
  )
}

export function Schichtbuch({ s, onZu }: { s: GameState; onZu: () => void }) {
  const runden = new Map<number, LogEntry[]>()
  for (const l of s.log) runden.set(l.runde, [...(runden.get(l.runde) ?? []), l])
  return (
    <Blatt titel="Schichtbuch" onZu={onZu}>
      <div className="schichtbuch">
        {[...runden].reverse().map(([r, zeilen]) => (
          <section key={r}>
            <h3>Runde {r}</h3>
            <ul>
              {zeilen.map((z, i) => (
                <li key={i} className={z.ton}>
                  {z.text}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {s.log.length === 0 && <p>Noch nichts zu beanstanden.</p>}
      </div>
    </Blatt>
  )
}

export function Uebergabe({ s, onAntritt }: { s: GameState; onAntritt: () => void }) {
  const neu = s.players[s.aktiv]
  const alt = s.stats.schichtBuch[s.stats.schichtBuch.length - 1]
  const maschinen = s.tiles.filter((t) => t.kind !== 'fluss' && t.kind !== 'endlager' && t.kind !== 'filter')
  const schwarz = maschinen.reduce((a, t) => a + n(t, 'schwarz'), 0)
  const orte = maschinen.filter((t) => n(t, 'schwarz') > 0).length
  const kaputt = maschinen.filter((t) => n(t, 'schwarz') > 0 && n(t, 'schwarz') >= (s.balance.plaetze[t.kind as 'kammer'] ?? 99))
  const ausgefallen = kaputt.filter((t) => t.kind !== 'kammer')
  const heiss = alle(s, 'kammer').reduce((a, k) => a + n(k, 'waerme'), 0)
  const r = Math.round(risiko(s) * 100)
  return (
    <div className="schleier dicht">
      <div className="blatt protokoll" role="dialog" aria-modal="true" aria-label="Übergabe">
        <p className="amtlich">Übergabeprotokoll Nr. {s.schicht - 1}</p>
        <h2>{neu.name} übernimmt</h2>
        {alt && (
          <p>
            {alt.spieler} geht nach {alt.runden} {alt.runden === 1 ? 'Runde' : 'Runden'} mit <Rubel wert={alt.rubel} vorzeichen /> nach Hause und erklärt, alles sei in bester Ordnung.
          </p>
        )}
        <ul className="maengel">
          <li>{schwarz === 0 ? 'Kein sichtbarer Schaden' : `${schwarz} schwarze${schwarz === 1 ? 'r Chip' : ' Chips'} auf ${orte} ${orte === 1 ? 'Feld' : 'Feldern'}`}</li>
          <li>{ausgefallen.length === 0 ? 'Alle Felder laufen' : `Kaputt: ${ausgefallen.map((t) => t.name).join(', ')}`}</li>
          {kaputt.length > ausgefallen.length && <li className="schlimm">{kaputt.filter((t) => t.kind === 'kammer').map((t) => t.name).join(', ')} ohne Reserve</li>}
          <li>{heiss === 0 ? 'Keine Restwärme' : `${heiss} Wärme liegt noch in ${alle(s, 'kammer').length === 1 ? 'der Kammer' : 'den Kammern'}`}</li>
          <li className={r > 0 ? 'schlimm' : ''}>Schmelzgefahr ohne Eingriff: {r} %</li>
        </ul>
        <button className="knopf haupt gross" onClick={onAntritt} autoFocus>
          Ich übernehme
        </button>
      </div>
    </div>
  )
}

const SCHLAGZEILEN = ['Kleine Unregelmäßigkeit ohne Bedeutung', 'Kraftwerk erreicht Zieltemperatur vorzeitig', 'Licht am Horizont jetzt auch nachts', 'Rekordwärme erfreut Anwohner', 'Reaktor beendet Dienst auf eigenen Wunsch']

function rang(rubel: number): string {
  if (rubel < 0) return 'Versetzt nach Norilsk'
  if (rubel < 15) return 'Hilfsheizer auf Probe'
  if (rubel < 40) return 'Schichtleiter zweiter Klasse'
  if (rubel < 70) return 'Schichtleiter erster Klasse'
  if (rubel < 100) return 'Held der Übergabe'
  return 'Direktor mit Datscha'
}

export function Ende({ spiel, onNochmal, onStart }: { spiel: Spiel; onNochmal: (gleich: boolean) => void; onStart: () => void }) {
  const s = spiel.s as GameState
  const e = s.ende
  if (!e) return null
  const kammer = s.tiles.find((t) => t.id === e.kammerId)
  const rang1 = [...s.players].sort((a, b) => b.rubel - a.rubel)
  const frei = e.art === 'freiwillig'
  const kopf = frei ? 'Werk planmäßig stillgelegt' : e.art === 'blackout' ? 'Moskau schaltet ab' : SCHLAGZEILEN[(s.runde + s.seed.length) % SCHLAGZEILEN.length]
  return (
    <div className="ende">
      <article className="zeitung">
        <header>
          <span>Nr. {s.runde}</span>
          <h1>Das Rote Kilowatt</h1>
          <span>Preis 3 Kopeken</span>
        </header>
        <h2>{kopf}</h2>
        <div className="spalten">
          <div>
            {frei ? (
              <p>
                Nach {s.runde} Runden wurde der Reaktor abgeschaltet, bevor er es selbst tun konnte. {s.solo ? s.players[0].name : 'Die Belegschaft'} zeigt sich enttäuscht.
              </p>
            ) : (
              <p>
                {kammer ? `Der Kern${kammer.name === 'Kammer' ? '' : ` aus ${kammer.name}`} hat in Runde ${s.runde} das Gebäude verlassen.` : `In Runde ${s.runde} ging das Licht aus.`}{' '}
                {e.wassili
                  ? 'Am Schalter saß Genosse Wassili. Er hat nach eigener Aussage nichts angefasst. Das war das Problem.'
                  : `Am Schalter saß ${e.spieler}. Verloren sind die Schichtkasse mit ${Math.max(0, e.verloren)} Rubel und ${e.strafe} Rubel Privatvermögen.`}
              </p>
            )}
            {e.kette.length > 0 && !frei && (
              <>
                <h3>Wie es dazu kam</h3>
                <ol className="kette">
                  {e.kette.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ol>
              </>
            )}
          </div>
          <div>
            {s.solo ? (
              <div className="ergebnis">
                <span className="gross">
                  <Rubel wert={s.players[0].rubel} />
                </span>
                <b>{rang(s.players[0].rubel)}</b>
                {spiel.rekord && <span className="rekord">Neue Bestleistung</span>}
              </div>
            ) : (
              <ol className="rangliste">
                {rang1.map((p, i) => (
                  <li key={p.name + i} className={p.name === e.spieler && !frei ? 'taeter' : ''}>
                    <span>
                      {i + 1}. {p.name}
                    </span>
                    <Rubel wert={p.rubel} />
                    <small>{!frei && p.name === e.spieler ? 'saß am Schalter' : i === 0 ? 'war rechtzeitig zu Hause' : `${p.strom} Strom geliefert`}</small>
                  </li>
                ))}
              </ol>
            )}
            <p className="zahlen">
              {s.stats.strom} Strom, {s.stats.reparaturen} Reparaturen, {s.stats.blackout} Blackouts, {s.stats.schichten} Schichten
            </p>
          </div>
        </div>
        <div className="reihe">
          <button className="knopf haupt gross" onClick={() => onNochmal(false)} autoFocus>
            Noch eine Partie
          </button>
          <button className="knopf" onClick={() => onNochmal(true)}>
            Dieselbe Anlage
          </button>
          <button className="knopf leise" onClick={onStart}>
            Zum Start
          </button>
        </div>
      </article>
    </div>
  )
}
