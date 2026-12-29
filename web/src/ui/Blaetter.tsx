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
  { z: { teil: 'elektrizitaet', wert: 3, verseucht: false }, name: 'Frequenz', text: TEIL_TEXT.elektrizitaet },
  { z: { teil: 'stab', wert: 4, verseucht: false }, name: 'Kontrollstab', text: TEIL_TEXT.stab },
  { z: { teil: 'wasser', wert: 2, verseucht: true }, name: 'Grüne Scheibe', text: 'Liegt unter einem Teil und heißt: verseucht. Am Rundenende verseucht es alles direkt daneben, außer Uran, Stäben und Verbrauchern. Uran verseucht immer. Wände und Wärmetauscher halten die Verseuchung auf, Löcher nicht. Der Rand des Reaktorkerns hält sie nicht auf.' },
  { z: { teil: 'netz', wert: 3, verseucht: false }, name: 'Verbraucher', text: TEIL_TEXT.netz },
]

export function Regelheft({ s, onZu }: { s: GameState | null; onZu: () => void }) {
  const b = s?.balance ?? DEFAULT_BALANCE
  return (
    <Blatt titel="Regelheft" onZu={onZu} breit>
      <section className="regeln-kurz">
        <p>
          <b>Ziel.</b> Alle bedienen nacheinander dasselbe Kraftwerk. Angeschlossene Verbraucher würfeln jede Runde. Nur wer Leistung bekommt, zahlt seinen Wurf in die Schichtkasse, und erst die Übergabe macht sie zu deinem Geld. Wer am Schalter sitzt, wenn der Kern schmilzt, verliert die Schichtkasse und die Hälfte seines Vermögens. Am Ende gewinnt, wer am meisten hat.
        </p>
        <p>
          <b>Das Brett.</b> Ein großes Sechseckgitter aus Brettteilen, auch Lager, Endlager und Netz liegen darauf. Auf jedem Platz liegt höchstens ein Teil. Dichte Wände schirmen ab, ein Loch in der Wand lässt alles durch, ein Wärmetauscher nur die Wasserwelle. Der Reaktorkern ist gelb, sein Rand hält die Verseuchung nicht auf. Die unterste Reihe kühlt Wasser am Rundenende. Darunter fließt der Fluss. Alle Plätze haben dieselbe Grundfarbe. Turbinen sitzen auf Ecken zwischen drei Plätzen. Das Netzteil hat keine Wand. Zu Beginn liegt ein Frequenzwürfel mit 1 an einer Turbine, noch getrennt von den Verbrauchern. Auf der Lehranlage liegen zwei Verbraucher im Endlager und zwei weiter unten, sonst liegen die Verbraucher auf dem Netzteil. Gewöhnliche Teile lassen vier Durchgänge am Rand offen, Endlager und Lagerhof haben Löcher. Deshalb hängt jedes Brett zusammen.
        </p>
        <p>
          <b>Start.</b> Die Partie beginnt in der normalen Spielphase. {s?.szenario === 'lehre' ? 'Auf der Lehranlage liegen nur die Verbraucher schon auf dem Brett. Uran und Stäbe liegen in der Kiste, Wasser holt man aus dem Fluss, Frequenzwürfel aus dem Vorrat.' : `${b.uran} Uran mit 1 und ${b.staebe} Kontrollstäbe auf 1 liegen schon auf dem Brett, so wie das Level es festlegt.`} Zwei Uran, die sich erreichen, heben sich. Ein Stab auf 1 dazwischen verbindet nichts. Frequenzwürfel und weitere Verbraucher bleiben im Vorrat, bis du sie legst. Jedes Legen kostet einen Handgriff.
        </p>
        <p>
          <b>Handgriffe.</b> Ein Handgriff trägt ein Teil: erst antippen, dann den Zielort antippen. Wasser, Uran und Stäbe bleiben in ihrer Zone. Wasser aus dem Fluss, ein Frequenzwürfel oder ein Verbraucher darf auf jeden freien Platz. Ein Frequenzwürfel startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl, bei mehreren die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Ein zurückgelegter Würfel folgt beim neuen Legen derselben Regel. Einen Stab verstellen kostet auch einen Handgriff. Du hast {b.handgriffe} Handgriffe je Runde, ab der vierten Runde einer Schicht einen weniger, nie unter {b.minHandgriffe}.
        </p>
        <p>
          <b>Kontrollstäbe.</b> Ein Stab ist eine Obergrenze. Zwei Uran, die denselben Stab berühren, sind über ihn verbunden und heben sich, aber keines steigt über den Stabwert. Kann eines deshalb nicht steigen, geht der Anstieg auf das andere, höchstens bis zum Stabwert. Uran direkt nebeneinander hält er nicht auf, das schaukelt sich bis {b.maxWert} hoch. Auf 1 lässt er nichts durch. Ohne Impuls kühlt Uran um {b.uranKuehlung}, auch wenn es über einen Stab verbunden ist, sofern der Stab niedriger ist als mindestens eines der Uran. Ist der Stab nicht niedriger als die Uranwürfel, bleibt das verbundene Uran stehen. Wer durch den umgeleiteten Anstieg gestiegen ist, kühlt nicht, und die Wärmeabgabe nimmt diesen Anstieg in derselben Runde nicht zurück, auch wenn das hebende Uran schon mindestens den Stabwert zeigt.
        </p>
        <p>
          <b>Ende.</b> Jedes Uran, das in einer Runde mindestens einen Impuls bekommt, zählt einen Brennstoffpunkt. Je {b.brennstoffTeiler} Punkte wird eine Einheit Brennstoff verbraucht, der Rest bleibt liegen. Der Vorrat reicht {b.brennstoff} Einheiten. Ist er leer, fährt das Werk nach dieser Runde herunter und es wird abgerechnet. Sind alle Verbraucher zerstört, endet die Partie ebenso und wird ohne Strafe abgerechnet. Vorher endet die Partie, wenn der Kern schmilzt, beim {b.schadenGrenze}. Schadensmarker, oder wenn die Natur verseucht ist: Von den grünen Scheiben im Fluss zeigen beim Wurf mehr als {b.umweltGrenze} Kopf. Wer am Schalter sitzt, verliert dann.
        </p>
      </section>
      <h3>Das passiert am Rundenende</h3>
      <ol className="ablauf">
        <li><b>Uranreaktion.</b> Jedes erreichbare Uran hebt das andere um {b.uranSchub}, höchstens bis {b.maxWert}. Über einen Stab steigt Uran nicht über den Stabwert. Ein blockierter Anstieg geht auf das andere verbundene Uran, höchstens bis zum Stabwert. Ohne Impuls kühlt Uran um {b.uranKuehlung}, nicht unter {b.minWert}. Verbundenes Uran kühlt, wenn der Stab niedriger ist als mindestens eines der Uran. Sonst bleibt es stehen. Wer durch den umgeleiteten Anstieg gestiegen ist, kühlt nicht, und die Wärmeabgabe nimmt diesen Anstieg in derselben Runde nicht zurück, auch wenn das hebende Uran schon mindestens den Stabwert zeigt.</li>
        <li><b>Uran am Maximum.</b> Uran auf {b.maxWert} bleibt stehen. Jeder weitere Heizimpuls gibt einen Schadensmarker. Die Wärme geht nicht ins Wasser. Beim {b.schadenGrenze}. Marker schmilzt der Kern.</li>
        <li><b>Wasser am Uran.</b> Uran hebt berührtes Wasser höchstens bis auf den eigenen Wert, aber nur wenn das Uran höher ist. Uran 6 neben Wasser 1 setzt das Wasser auf 6. Uran 1 hebt Wasser 1 nicht. Uran senkt Wasser nie. Gibt es Wärme ab, sinkt es um die Stufen, um die die berührten Wasserwürfel in diesem Schritt steigen, nicht unter 1. Uran 4, das zwei Wärme abgibt, wird Uran 2. Ohne Abgabe bleibt der Wert. Die Erhöhung gilt einmal und verteilt sich auf mehrere niedrigere Wasser so gleichmäßig wie möglich, zuerst auf das kühlste. Ein Wärmetauscher trägt diese Änderung nicht. Die Änderung läuft sofort durch das Wasser weiter, auch durch einen Wärmetauscher, in einem Zug aber nur zum direkt angrenzenden Wasser. Im nächsten Zug kann der neu erwärmte Würfel einen Platz weitergeben. Erwärmt ein Wasser dabei ein benachbartes Wasser, kühlt es selbst um die Stufen, um die der Nachbar wirklich steigt, bei mehreren Nachbarn um die Summe. Wasser fällt dabei nicht unter 1. Die Wärme wandert.</li>
        <li><b>Turbinen.</b> Dampf ab 2 gibt {b.turbinenLeistung} ab und hebt den niedrigsten Frequenzwürfel auf einem der drei Plätze dieser Turbine. Ein Würfel daneben steigt dadurch nicht. Ohne Platz an der Frequenz wird kein Dampf verbraucht. Verseuchter Dampf verseucht den Würfel, den er hebt. Vom gesunkenen Dampf läuft keine Wasserwelle. Von den erhöhten Frequenzwürfeln läuft die Änderung sofort weiter, in einem Zug aber nur zum direkt angrenzenden Würfel. Im nächsten Zug kann der neu erhöhte Würfel einen Platz weitergeben. Erhöht ein Frequenzwürfel dabei einen Nachbarn, sinkt er selbst um die Stufen, um die der Nachbar wirklich steigt, bei mehreren Nachbarn um die Summe, nicht unter 1.</li>
        <li><b>Verbraucherbedarf.</b> Jeder Verbraucher, der einen Frequenzwürfel berührt, würfelt 1 bis 6. Wer keinen berührt, würfelt nicht. Die Würfel drehen sich kurz. Der Wurf ist in der Vorschau noch unbekannt.</li>
        <li><b>Verbraucher an der Frequenz.</b> Direkt nach dem Wurf senkt jeder angeschlossene Verbraucher die Frequenz insgesamt um 1, aber nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste, bei gleichem Wert der kleinere Platz. Gleiche Werte ändern nichts. Er hebt nie. Wer mindestens einen Würfel senkt, zahlt seinen Wurf. Ein Würfel ändert sich dabei höchstens einmal. Die Senkung startet keine Frequenzwelle. Der Nachbar des gesenkten Würfels bleibt unverändert.</li>
        <li><b>Verbraucherschäden.</b> Wer danach eine Frequenz von {b.zerstoerungUnten} oder {b.zerstoerungOben} berührt, ist zerstört. Zwischenwerte während der Runde zerstören nicht.</li>
        <li><b>Ufer.</b> Wasser in der untersten Reihe kühlt um 1. Verseuchtes Wasser bringt eine grüne Scheibe in den Fluss. Die Kühlung startet keine Wasserwelle. Der Nachbar des gekühlten Würfels bleibt unverändert.</li>
        <li><b>Verseuchung.</b> Uran und verseuchte Teile verseuchen empfängliche Nachbarn über offene Kanten, eine Kante je Runde. Wände und Wärmetauscher halten sie auf. Uran, Stäbe und Verbraucher bleiben frei.</li>
        <li><b>Natur.</b> Liegen mehr als {b.umweltGrenze} grüne Scheiben im Fluss, werden sie geworfen. Mehr Kopf als {b.umweltGrenze} verlieren die Partie.</li>
        <li><b>Brennstoff.</b> Die gesammelten Impulse verbrauchen Brennstoff. Kernschmelze und Natur gehen einer normalen Abrechnung vor.</li>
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
        {s.szenario === 'zufall'
          ? 'Zwölf Brettteile, verdeckt gemischt und mit einer zufälligen Seite nach oben gelegt. Was wo liegt, entscheidet, wo Dampf und Strom hinkommen und wo das Lager sicher ist.'
          : 'Neun Brettteile, immer gleich gelegt. Der Wärmetauscher rechts am Kern gibt die Wärme an die Turbine weiter, ohne sie zu verseuchen.'}
        {' Uran und Stäbe liegen schon auf dem Brett.'}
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
