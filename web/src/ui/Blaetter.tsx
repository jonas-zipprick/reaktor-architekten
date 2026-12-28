import { useEffect, useRef, type ReactNode } from 'react'
import { seiteVon, teilPlan } from '../game/brett.ts'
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
  { z: { teil: 'wasser', wert: 1, verseucht: false }, name: 'Wasser und Dampf', text: TEIL_TEXT.wasser },
  { z: { teil: 'uran', wert: 3, verseucht: false }, name: 'Uran', text: TEIL_TEXT.uran },
  { z: { teil: 'elektrizitaet', wert: 4, verseucht: false }, name: 'Elektrizität', text: TEIL_TEXT.elektrizitaet },
  { z: { teil: 'stab', wert: 4, verseucht: false }, name: 'Kontrollstab', text: TEIL_TEXT.stab },
  { z: { teil: 'waerme', wert: 0, verseucht: false }, name: 'Wärme', text: TEIL_TEXT.waerme },
  { z: { teil: 'schwarz', wert: 0, verseucht: true }, name: 'Schwarze Chips und Spaltprodukte', text: TEIL_TEXT.schwarz },
  { z: { teil: 'wasser', wert: 2, verseucht: true }, name: 'Grüne Scheibe', text: 'Liegt unter einem Teil und heißt: verseucht. Am Rundenende verseucht es alles direkt daneben, außer Uran, Stäben und dem Netz. Uran verseucht immer. Wände halten die Verseuchung auf, Löcher nicht, und der Rand des Reaktorkerns lässt sie nicht nach außen.' },
  { z: { teil: 'trafo', wert: 0, verseucht: false }, name: 'Trafo', text: TEIL_TEXT.trafo },
]

export function Regelheft({ s, onZu }: { s: GameState | null; onZu: () => void }) {
  const b = s?.balance ?? DEFAULT_BALANCE
  return (
    <Blatt titel="Regelheft" onZu={onZu} breit>
      <section className="regeln-kurz">
        <p>
          <b>Ziel.</b> Alle bedienen nacheinander dasselbe Kraftwerk. Strom bringt Rubel in die Schichtkasse, und erst die Übergabe macht sie zu deinem Geld. Wer am Schalter sitzt, wenn der Kern schmilzt, verliert die Schichtkasse und die Hälfte seines Vermögens. Am Ende gewinnt, wer am meisten hat.
        </p>
        <p>
          <b>Das Brett.</b> Ein großes Sechseckgitter aus Brettteilen, auch Lager, Endlager und Netz liegen darauf. Auf jedem Platz liegt höchstens ein Teil. Dichte Wände schirmen ab, ein Loch in der Wand lässt alles durch, ein Wärmetauscher nur die Wärme von Wasser zu Wasser. Der Reaktorkern ist gelb, die unterste Reihe ist das Ufer, darunter fließt der Fluss. Turbinen sitzen auf Ecken zwischen drei Plätzen, Trafos sind aufgedruckt. Gewöhnliche Teile lassen vier Durchgänge am Rand offen, Netz, Endlager und Lagerhof haben Löcher. Deshalb hängt jedes Brett zusammen.
        </p>
        <p>
          <b>Aufbau.</b> Außer in der Lehranlage legst du zuerst das Lager an: {b.uran} Uran mit 1 und {b.staebe} Kontrollstäbe mit einem Wert deiner Wahl, auf freie Plätze. Das kostet nichts. Gelagertes Uran braucht einen Stab auf 1 daneben.
        </p>
        <p>
          <b>Handgriffe.</b> Ein Handgriff trägt ein Teil: erst antippen, dann den Zielort antippen. Es bleibt in seiner Zone, beliebig weit. Wasser kommt aus dem Fluss nur ans Ufer, und nur vom Ufer kippt man in den Fluss. Neue Elektrizität kommt neben einen Trafo, höchstens {b.elektrizitaet} sind im Spiel. Einen Stab verstellen kostet auch einen Handgriff. Du hast 6 Handgriffe je Runde, ab der vierten Runde einer Schicht einen weniger, nie unter 5.
        </p>
        <p>
          <b>Kontrollstäbe.</b> Ein Stab direkt daneben hält Uran auf, das so viel oder mehr zeigt wie er. Zwei Uran, die denselben Stab berühren, sind über ihn verbunden, aber nur Uran, das weniger zeigt als er, hebt durch ihn hindurch. Auf 1 hält er alles auf, auf 4 lässt er den Reaktor bis 4 laufen, dann fällt das Uran auf 1.
        </p>
        <p>
          <b>Ende.</b> Der Brennstoff reicht für {b.brennstoff} Spaltprodukte. Ist das letzte gefallen, fährt das Werk nach dieser Runde herunter und es wird abgerechnet. Vorher endet die Partie, wenn der Kern schmilzt, weil etwas, das neben Uran fallen muss, keinen freien Platz findet, oder wenn die Natur verseucht ist: Von den grünen Scheiben im Fluss zeigen beim Wurf mehr als 4 Kopf. Wer am Schalter sitzt, verliert dann.
        </p>
      </section>
      <h3>Das passiert am Rundenende</h3>
      <ol className="ablauf">
        <li>
          <b>Turbinen.</b> Jeder Dampfwürfel an einer Turbine sinkt um 1 und hebt den niedrigsten Elektrizitätswürfel an derselben Turbine um 1. Über 6 fällt der Rest als Kabelbrand daneben.
        </li>
        <li>
          <b>Netz.</b> Jeder Trafo nimmt einen Elektrizitätswürfel direkt daneben, der mindestens 4 und mindestens die Netzlast zeigt. Der Würfel sinkt um 1, die Schichtkasse bekommt so viele Rubel, wie die Netzlast zeigt. Die erste Lieferung bringt 5 Rubel Anfahrprämie. Ein Trafo, der schon geliefert hat und keinen Würfel findet, hat Blackout: Die Schichtkasse zahlt die Netzlast. Zeigt ein Würfel 3 über der Netzlast, ist Überspannung.
        </li>
        <li>
          <b>Ufer.</b> Wasser in der untersten Reihe kühlt um 1.
        </li>
        <li>
          <b>Wasser und Uran.</b> Alles geht vom Stand davor aus. Wasser am Uran geht um 1 auf das höchste Uran daneben zu. Anderes Wasser gleicht sich um 1 an Wasser daneben an, das 2 oder mehr abweicht. Wärme hebt das kälteste Wasser daneben um 1. Uran heizt nur über offene Kanten, Wasser auch durch Wärmetauscher. Uran wird von jedem Uran, das es erreicht, um 1 gehoben: direkt daneben, oder über einen Stab, den beide berühren. Über eine Lücke wirkt es nicht. Ein Stab daneben verhindert das, wenn das Uran so viel oder mehr zeigt wie er. Nicht gehobenes Uran fällt auf 1.
        </li>
        <li>
          <b>Legen.</b> Was herabfällt, legst du auf einen freien Platz direkt daneben, ohne Wand dazwischen: Wärme, Spaltprodukte, Kabelbrand, Kesselstein, Netzfehler. Gibt es nur einen Platz, liegt es von selbst.
        </li>
        <li>
          <b>Verseuchung.</b> Jedes verseuchte Teil und jedes Uran verseucht alles direkt daneben, außer Uran, Stäben und dem Netz. Nicht durch Wände, aber durch Löcher, und nicht aus dem Kern hinaus.
        </li>
        <li>
          <b>Fluss.</b> Je 3 Chips im Fluss kosten 1 Rubel.
        </li>
        <li>
          <b>Natur.</b> Liegen mehr als 4 grüne Scheiben im Fluss, werden sie wie Münzen geworfen. Zeigen mehr als 4 Kopf, ist die Partie verloren, wie bei einer Kernschmelze.
        </li>
        <li>
          <b>Verbraucher.</b> Die fünf Verbraucher würfeln, die Netzlast geht um 1 auf ihren Durchschnitt zu.
        </li>
      </ol>
      <h3>Schicht übergeben</h3>
      <p>
        Nach mindestens einer Runde und vor dem ersten Handgriff. Erst dann gehört dir die Schichtkasse. Allein übernimmt Genosse Wassili für eine Runde, fasst nichts an und behält die Einnahmen. Schmilzt der Kern bei ihm, endet die Partie, und du behältst dein Geld.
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
      <h3>Fluss, Strom und Aufbau</h3>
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

export function InfoBlatt({ s, ziel, onZu }: { s: GameState; ziel: InfoZiel; onZu: () => void }) {
  if (ziel === 'netz') {
    return (
      <Blatt titel="Netz" onZu={onZu}>
        <p className="regel">{NETZ_TEXT}</p>
        <p>
          Jetzt: Verbraucher {s.verbraucher.join(', ')}, Netzlast {s.netzlast}. Ein Trafo braucht {Math.max(s.balance.syncSchwelle, s.netzlast)} und bringt {s.netzlast} Rubel.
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
        {s.szenario === 'zufall'
          ? 'Zwölf Brettteile, verdeckt gemischt und mit einer zufälligen Seite nach oben gelegt. Was wo liegt, entscheidet, wo Dampf und Strom hinkommen und wo das Lager sicher ist.'
          : 'Neun Brettteile, immer gleich gelegt. Der Wärmetauscher rechts am Kern gibt die Wärme an die Turbine weiter, ohne sie zu verseuchen.'}
        {s.phase === 'aufbau' ? ' Leg jetzt das Lager an: Tipp eine Kiste und dann einen freien Platz.' : ''}
      </p>
      <ul className="lieferliste">
        {s.brett.teile.map((t) => {
          const seite = seiteVon(t)
          return (
            <li key={t.id}>
              <b>
                {teilPlan(t.id)?.name}, Seite {seite?.name}
              </b>{' '}
              {seite?.text}
            </li>
          )
        })}
      </ul>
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
  const produkte = s.plaetze.filter((z) => z?.teil === 'schwarz' && z.verseucht).length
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
          <li>{produkte === 0 ? 'Keine Spaltprodukte auf dem Brett' : `${produkte} Spaltprodukte auf dem Brett`}</li>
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
  const kopf = e.art === 'freiwillig' ? 'Werk planmäßig stillgelegt' : e.art === 'abgebrannt' ? 'Brennstoff restlos verwertet' : e.art === 'verseucht' ? 'Fische leuchten jetzt auch tagsüber' : SCHLAGZEILEN[(s.runde + s.seed.length) % SCHLAGZEILEN.length]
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
            {e.art === 'abgebrannt' && <p>Nach {s.runde} Runden ist das letzte Spaltprodukt gefallen. Das Werk fährt ordnungsgemäß herunter. Die Belegschaft bittet um eine neue Lieferung und Urlaub.</p>}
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
              {s.stats.strom} Strom, {s.stats.spaltprodukte} Spaltprodukte, {s.stats.blackout} Blackouts, {s.stats.schichten} Schichten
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
