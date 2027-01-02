import { useEffect, useRef, type ReactNode } from 'react'
import { DEFAULT_BALANCE } from '../game/config.ts'
import type { GameState, LogEntry, Stueck } from '../game/types.ts'
import type { InfoZiel } from './Brett.tsx'
import { ABLAGE_TEXT, ABLAGE_TITEL, NETZ_TEXT, ortInfo, TEIL_TEXT } from './erklaerung.ts'
import { Rubel } from './Leisten.tsx'
import { StueckSvg } from './Stueck.tsx'
import type { Spiel } from './useSpiel.ts'
import { vorschau } from './useSpiel.ts'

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

const LEGENDE: { z: Stueck; name: string; text: string }[] = [
  { z: { teil: 'wasser', wert: 1, verseucht: false }, name: 'Wasser', text: TEIL_TEXT.wasser },
  { z: { teil: 'uran', wert: 3, verseucht: false }, name: 'Uran', text: TEIL_TEXT.uran },
  { z: { teil: 'elektrizitaet', wert: 3, verseucht: false }, name: 'Frequenz', text: TEIL_TEXT.elektrizitaet },
  { z: { teil: 'stab', wert: 4, verseucht: false }, name: 'Kontrollstab', text: TEIL_TEXT.stab },
  { z: { teil: 'wasser', wert: 2, verseucht: true }, name: 'Grüne Scheibe', text: 'Liegt unter einem Teil und heißt: verseucht. Am Rundenende verseucht es die vier Nachbarn, außer Uran, Stäben und Verbrauchern. Uran verseucht immer. Der Rand des Reaktorkerns hält die Verseuchung nicht auf.' },
  { z: { teil: 'netz', wert: 3, verseucht: false }, name: 'Verbraucher', text: TEIL_TEXT.netz },
]

export function Regelheft({ s, onZu }: { s: GameState | null; onZu: () => void }) {
  const b = s?.balance ?? DEFAULT_BALANCE
  return (
    <Blatt titel="Regelheft" onZu={onZu} breit>
      <section className="regeln-kurz">
        <p>
          <b>Ziel.</b> Alle bedienen nacheinander dasselbe Kraftwerk. Trifft Energie einen Verbraucher, steigt er um 1, höchstens bis 6. Der Verbraucher sendet nichts. Bei der Schichtübergabe wird ein Verbraucher auf 1 oder 6 zerstört. Die anderen bleiben. Die Übergabe macht die Schichtkasse zu deinem Geld. Wer am Schalter sitzt, wenn der Kern schmilzt, verliert die Schichtkasse und die Hälfte seines Vermögens. Am Ende gewinnt, wer am meisten hat.
        </p>
        <p>
          <b>Das Brett.</b> Ein quadratisches Raster. Jeder Platz hat höchstens vier Nachbarn: Norden, Osten, Süden und Westen. Diagonalen zählen nicht. Auf jedem Platz liegt höchstens ein Chipstapel. Die Höhe des Stapels ist der Wert. Der Reaktorkern ist markiert, sein Rand hält die Verseuchung nicht auf. Die Turbine sitzt auf einem Platz. Die unterste Reihe kühlt Wasser am Rundenende. Darunter fließt der Fluss.
        </p>
        <p>
          <b>Start.</b> Die Partie beginnt in der normalen Spielphase. {s?.szenario === 'lehre' ? 'Auf der Lehranlage liegen nur die Verbraucher schon auf dem Brett, in den Ecken. Uran und Stäbe liegen in der Kiste, Wasser holt man aus dem Fluss, Frequenzwürfel aus dem Vorrat.' : `${b.uran} Uran mit 1 und ${b.staebe} Kontrollstäbe auf 1 liegen schon auf dem Brett.`} Ein Klick auf eine Richtung beendet die Runde.
        </p>
        <p>
          <b>Züge.</b> Ein Zug trägt ein Teil: erst antippen, dann den Zielort antippen. Jeder freie Platz ist erlaubt, auch ungünstige Lagen. Ein Frequenzwürfel startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl, bei mehreren die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Einen Stab verstellen geht auch. Es gibt keine Grenze, und kein Zug verbraucht eine Zahl.
        </p>
        <p>
          <b>Kontrollstäbe.</b> Ein Neutron fliegt durch einen Stab, wenn das sendende Uran mindestens den Stabwert zeigt. Zeigt es weniger, hält der Stab das Neutron auf, und dahinter wird kein Uran getroffen. Uran, das kein Wasser trifft, kühlt nicht. Trifft es Wasser und kein Neutron, kühlt es um {b.uranKuehlung}.
        </p>
        <p>
          <b>Ende.</b> Jedes Uran, das in einer Runde von einem Neutron getroffen wird, zählt einen Brennstoffpunkt. Je {b.brennstoffTeiler} Punkte wird eine Einheit Brennstoff verbraucht, der Rest bleibt liegen. Der Vorrat reicht {b.brennstoff} Einheiten. Ist er leer, fährt das Werk nach dieser Runde herunter und es wird abgerechnet. Sind alle Verbraucher zerstört, endet die Partie ebenso und wird ohne Strafe abgerechnet. Vorher endet die Partie, wenn der Kern schmilzt, beim {b.schadenGrenze}. Schadensmarker, oder wenn die Natur verseucht ist: Von den grünen Scheiben im Fluss zeigen beim Wurf mehr als {b.umweltGrenze} Kopf. Wer am Schalter sitzt, verliert dann.
        </p>
      </section>
      <h3>Das passiert am Rundenende</h3>
      <ol className="ablauf">
        <li><b>Richtung.</b> Die Richtungsknöpfe stehen wie Pfeiltasten. Der Pfeil zeigt, wohin die Teilchen fliegen: unten Nord nach Süd, oben Süd nach Nord, rechts West nach Ost, links Ost nach West. Ein Klick beendet die Runde. Neutronen, Wärmeteilchen, Turbinenschüsse und die Energie zu den Verbrauchern fliegen nur in diese Richtung. Eine zweite Richtung gibt es nicht. Änderungen gelten sofort.</li>
        <li><b>Wasser.</b> Die Augenzahl ist nur die Temperatur. Der Würfel bleibt Wasser. Ein Wärmeteilchen fliegt ein Feld in die gewählte Richtung. Liegt dort Wasser und ist das sendende Wasser wärmer, gibt es {b.waermeMenge} ab und kühlt um dieselbe Zahl. Ist das nächste Wasser gleich warm oder wärmer, passiert nichts. Wasser 6 nördlich von Wasser 1 wird bei Nord nach Süd 5 und 2. Bei Süd nach Nord fliegt das nördliche Teilchen nicht nach Süden. Ab Temperatur 2 kann dasselbe Wasser die Turbine antreiben. Die Turbinenregel nennt dieses Wasser Dampf.</li>
        <li><b>Uran, Stab und Frequenz.</b> In der gewählten Richtung sendet jedes Uran ein Neutron geradeaus. Das erste Uran auf dem Weg steigt um {b.uranSchub}, höchstens bis {b.maxWert}. Steht es schon auf {b.maxWert}, gibt der Treffer einen Schadensmarker. Beim {b.schadenGrenze}. Marker schmilzt der Kern. Das sendende Uran bleibt stehen. Ein Stab lässt das Neutron durch, wenn das sendende Uran mindestens den Stabwert zeigt. Sonst hält er es auf. Uran heizt nur das Wasser in Flugrichtung, höchstens bis zum eigenen Wert und höchstens um {b.quellenWaerme}. Es sinkt um die abgegebene Wärme, nicht unter {b.minWert}. Eine höhere Frequenz gibt 1 an die niedrigere Frequenz in Flugrichtung und sinkt um 1. Zeigt die Richtung von der niedrigeren zur höheren, passiert nichts.</li>
        <li><b>Danach.</b> Uran, das Wasser getroffen und kein Neutron abbekommen hat, kühlt um {b.uranKuehlung}. Uran ohne Wassertreffer kühlt nicht. In der gewählten Richtung schießt Wasser ab 2 an der Turbine ein Feld weit. Wasser und Frequenzwürfel müssen beide die Turbine berühren. Trifft der Schuss, gibt das Wasser {b.turbinenLeistung} ab und der Frequenzwürfel steigt um {b.turbinenLeistung}, einmal je Wasserwürfel. In der gewählten Richtung schiebt ein Frequenzwürfel ein Feld weit Energie. Trifft sie einen Verbraucher, steigt der Verbraucher um 1, höchstens bis 6, und der Frequenzwürfel sinkt um 1. Ein Richtungsklick senkt ihn nicht. Frequenz {b.zerstoerungUnten} oder {b.zerstoerungOben} zerstört den Verbraucher daneben. Wasser in der untersten Reihe kühlt um 1.</li>
        <li><b>Verseuchung.</b> Uran und verseuchte Teile verseuchen empfängliche Nachbarn, eine Kante je Runde. Uran, Stäbe und Verbraucher bleiben frei.</li>
        <li><b>Natur.</b> Liegen mehr als {b.umweltGrenze} grüne Scheiben im Fluss, werden sie geworfen. Mehr Kopf als {b.umweltGrenze} verlieren die Partie.</li>
        <li><b>Brennstoff.</b> Die gesammelten Impulse verbrauchen Brennstoff. Kernschmelze und Natur gehen einer normalen Abrechnung vor.</li>
      </ol>
      <h3>Schicht übergeben</h3>
      <p>
        Nach mindestens einer Runde und bevor du etwas anfasst. Erst dann gehört dir die Schichtkasse. Ein Verbraucher auf 1 oder 6 wird zerstört. Die anderen bleiben. Allein übernimmt Genosse Wassili für eine Runde, fasst nichts an und behält die Einnahmen. Schmilzt der Kern bei ihm, endet die Partie, und du behältst dein Geld.
      </p>
      <h3>Netz</h3>
      <p>{NETZ_TEXT}</p>
      <h3>Teile</h3>
      <ul className="legende">
        {LEGENDE.map((l) => (
          <li key={l.name}>
            <StueckSvg z={l.z} groesse={40} />
            <span>
              <b>{l.name}</b> {l.text}
            </span>
          </li>
        ))}
      </ul>
      <h3>Fluss und Strom</h3>
      <ul className="legende">
        {(Object.keys(ABLAGE_TEXT) as (keyof typeof ABLAGE_TEXT)[]).map((a) => (
          <li key={a}>
            <span>
              <b>{ABLAGE_TITEL[a]}</b> {ABLAGE_TEXT[a]}
            </span>
          </li>
        ))}
      </ul>
    </Blatt>
  )
}

export function InfoBlatt({ s, ziel, onZu, konto }: { s: GameState; ziel: InfoZiel; onZu: () => void; konto?: { start: number; ende: number; teile: { text: string; d: number }[] } }) {
  if (ziel === 'netz') {
    return (
      <Blatt titel="Netz" onZu={onZu}>
        <p className="regel">{NETZ_TEXT}</p>
        <p>
          Jetzt: Verbraucher {s.plaetze.flatMap((z) => (z?.teil === 'netz' ? [z.wert] : [])).join(', ')}. Schadensmarker {s.schaden} von {s.balance.schadenGrenze}.
        </p>
      </Blatt>
    )
  }
  const info = ortInfo(s, ziel)
  const z = typeof ziel === 'number' ? s.plaetze[ziel] : null
  return (
    <Blatt titel={info.titel} onZu={onZu}>
      {z && (
        <div className="grossbild">
          <StueckSvg z={z} groesse={84} />
        </div>
      )}
      {info.hinweis && <p className="hinweis">{info.hinweis}</p>}
      {konto && konto.teile.length > 0 && (
        <p className="regel">
          Gleich: {konto.start}
          {konto.teile.map((t) => ` ${t.d > 0 ? '+' : '−'}${Math.abs(t.d)} ${t.text.replace(/^[+−-]\d+\s/, '')}`).join(',')}
          {`, Ergebnis ${konto.ende}. Der Wurf der Verbraucher und der Natur ist darin noch nicht enthalten.`}
        </p>
      )}
      {info.absaetze.map((a, i) => (
        <p key={i} className={i === 0 ? 'regel' : ''}>
          {a}
        </p>
      ))}
    </Blatt>
  )
}

export function Lieferschein({ s, onZu }: { s: GameState; onZu: () => void }) {
  return (
    <Blatt titel="Lieferschein" onZu={onZu}>
      <p>
        Quadratisches Brett, {s.brett.breite} mal {s.brett.hoehe} Plätze. Jeder Platz hat vier Nachbarn. Die Turbine liegt auf Platz {s.brett.turbinen.join(', ') || 'keinem'}. Uran und Stäbe liegen schon auf dem Brett. Ein Frequenzwürfel liegt an der Turbine.
      </p>
      <button className="knopf haupt gross" onClick={onZu}>
        Empfang bestätigen
      </button>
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
  const uran = s.plaetze.filter((z) => z?.teil === 'uran')
  const hoch = Math.max(0, ...uran.map((z) => z!.wert))
  const verseucht = s.plaetze.filter((z) => z?.verseucht).length
  const blick = vorschau({ ...s, phase: 'spiel' })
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
          <li>{uran.length === 0 ? 'Kein Uran auf dem Brett' : `${uran.length} Uran, das höchste zeigt ${hoch}`}</li>
          <li>{s.schaden === 0 ? 'Keine Schadensmarker' : `${s.schaden} von ${s.balance.schadenGrenze} Schadensmarkern`}</li>
          <li>{verseucht === 0 ? 'Nichts verseucht' : `${verseucht} Teile verseucht`}</li>
          <li className={blick.schmilzt ? 'schlimm' : ''}>{blick.schmilzt ? 'Ohne Eingriff schmilzt der Kern am Rundenende.' : 'Eine Runde ohne Eingriff übersteht die Anlage.'}</li>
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
  const rang1 = [...s.players].sort((a, b) => b.rubel - a.rubel)
  const geschmolzen = e.art === 'schmelze' || e.art === 'verseucht'
  const kopf = e.art === 'freiwillig' ? 'Werk planmäßig stillgelegt' : e.art === 'abgebrannt' ? 'Brennstoff restlos verwertet' : e.art === 'netzlos' ? 'Kein Verbraucher mehr am Netz' : e.art === 'verseucht' ? 'Fische leuchten jetzt auch tagsüber' : SCHLAGZEILEN[(s.runde + s.seed.length) % SCHLAGZEILEN.length]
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
            {e.art === 'freiwillig' && <p>Nach {s.runde} Runden wurde der Reaktor abgeschaltet, bevor er es selbst tun konnte. {s.solo ? s.players[0].name : 'Die Belegschaft'} zeigt sich enttäuscht.</p>}
            {e.art === 'abgebrannt' && <p>Nach {s.runde} Runden ist der Brennstoff verbraucht. Das Werk fährt ordnungsgemäß herunter. Die Belegschaft bittet um eine neue Lieferung und Urlaub.</p>}
            {e.art === 'netzlos' && <p>Nach {s.runde} Runden ist kein Verbraucher mehr übrig. Die Frequenz hat sie zerstört. Es wird abgerechnet, ohne Strafe.</p>}
            {geschmolzen && (
              <p>
                {e.art === 'verseucht' ? `In Runde ${s.runde} hat die Natur aufgegeben. Zu viele grüne Scheiben im Fluss zeigten Kopf.` : `In Runde ${s.runde} hat der Kern das Gebäude verlassen.`}{' '}
                {e.wassili
                  ? 'Am Schalter saß Genosse Wassili. Er hat nach eigener Aussage nichts angefasst. Das war das Problem.'
                  : `Am Schalter saß ${e.spieler}. Verloren sind die Schichtkasse mit ${Math.max(0, e.verloren)} Rubel und ${e.strafe} Rubel Privatvermögen.`}
              </p>
            )}
            {e.kette.length > 0 && geschmolzen && (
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
                  <li key={p.name + i} className={geschmolzen && p.name === e.spieler ? 'taeter' : ''}>
                    <span>
                      {i + 1}. {p.name}
                    </span>
                    <Rubel wert={p.rubel} />
                    <small>{geschmolzen && p.name === e.spieler ? 'saß am Schalter' : i === 0 ? 'war rechtzeitig zu Hause' : `${p.strom} Strom geliefert`}</small>
                  </li>
                ))}
              </ol>
            )}
            <p className="zahlen">
              {s.stats.strom} Strom, {s.schaden} Schadensmarker, {s.stats.schichten} Schichten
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
