import { amNetz, bedarfJetzt, dampf, eins, feld, n, plaetze, wasser } from '../game/anlage.ts'
import { mussUebergeben } from '../game/ablauf.ts'
import { pruefe } from '../game/moves.ts'
import { risiko } from '../game/risiko.ts'
import type { GameState, Tile } from '../game/types.ts'
import { vorschau } from '../game/vorschau.ts'

export interface Tipp {
  text: string
  von?: string
  nach?: string
  /** So viele Chips meint der Satz. Beim Aufnehmen liegen gleich so viele in der Hand. */
  n?: number
  knopf?: 'runde' | 'uebergabe'
}

/** Was der Spieler schon einmal getan hat. Folgt aus der Partie und übersteht damit Neuladen und Rückgängig. */
const kannSchon = (s: GameState) => ({
  netz: s.stats.bedarf > 0,
  rost: s.stats.reparaturen > 0,
  kasse: s.stats.schichtBuch.length > 0,
})

/** Alles Wichtige kam einmal vor, Wassili hält sich ab jetzt heraus. */
export const istEingefuehrt = (s: GameState): boolean => Object.values(kannSchon(s)).every(Boolean)

const kaputtestes = (s: GameState): Tile | undefined =>
  s.tiles
    .filter((t) => t.kind !== 'fluss' && t.kind !== 'endlager' && t.kind !== 'filter' && n(t, 'schwarz') > 0 && !(t.kind === 'kammer' && n(t, 'uran') > 0))
    .sort((a, b) => n(b, 'schwarz') - n(a, 'schwarz'))[0]

/**
 * Der nächste sinnvolle Satz für die Lehranlage. Folgt dem Zustand statt einem Drehbuch,
 * damit Abweichungen die Einführung nicht aus dem Tritt bringen.
 */
export function tipp(s: GameState, gefahr = risiko(s)): Tipp | null {
  const kann = kannSchon(s)
  const kammer = eins(s, 'kammer')
  const trommel = eins(s, 'trommel')
  const turbine = eins(s, 'turbine')
  const uran = n(kammer, 'uran')
  const blau = wasser(kammer)
  const dreh = n(turbine, 'dreh')
  const quelle = ['becken-1', 'kondensator-1', 'fluss-1'].map((id) => feld(s, id)).find((t) => t && (t.kind === 'fluss' || wasser(t) > 0) && pruefe(s, 'wasser', t.id, kammer.id).max > 0)
  const v = vorschau(s)

  if (mussUebergeben(s)) {
    return { text: 'Deine Hände zittern, kein Handgriff übrig. Die Schicht ist vorbei. Übergib.', knopf: 'uebergabe' }
  }
  if (v.geschmolzen && s.handgriffe > 0) {
    if (quelle && pruefe(s, 'wasser', quelle.id, kammer.id).max > 0) {
      return { text: 'Halt. So schmilzt der Kern noch diese Runde. Trag Wasser hinein.', von: quelle.id, nach: kammer.id }
    }
    if (n(kammer, 'uran') > 0 && pruefe(s, 'uran', kammer.id, 'stab-1').max > 0) {
      return { text: 'Halt. So schmilzt der Kern noch diese Runde. Für Wasser ist kein Platz oder keine Quelle da. Hol Uran heraus.', von: kammer.id, nach: 'stab-1' }
    }
  }
  const kammerDanach = feld(v.nachher, kammer.id)
  const restwaerme = kammerDanach ? n(kammerDanach, 'waerme') : 0
  const jetztStecken = !amNetz(s) && dreh >= s.balance.syncDrehzahl && s.handgriffe > 0
  const inKammerJetzt = dampf(kammer)
  if (inKammerJetzt > 0 && s.handgriffe > 0 && pruefe(s, 'dampf', kammer.id, trommel.id).max > 0) {
    return { text: 'Wärme und Wasser sind zu Dampf geworden. Der bleibt in der Kammer. Trag ihn selbst zur Dampftrommel.', von: kammer.id, nach: trommel.id, n: Math.min(3, inKammerJetzt) }
  }
  const trommelDampf = dampf(trommel)
  const turbinenDampf = dampf(turbine)
  const turbinenZiel = amNetz(s) ? bedarfJetzt(s) : Math.max(0, s.balance.syncDrehzahl - dreh)
  if (trommelDampf > 0 && turbinenDampf < turbinenZiel && s.handgriffe > 0 && pruefe(s, 'dampf', trommel.id, turbine.id).max > 0) {
    const nimm = Math.min(3, trommelDampf, turbinenZiel - turbinenDampf, pruefe(s, 'dampf', trommel.id, turbine.id).max)
    return { text: `Der Dampf bleibt in der Trommel, bis du ihn trägst. Leg ${nimm} auf die Turbine. Was du nicht brauchst, bleibt liegen oder geht später am Bypass vorbei.`, von: trommel.id, nach: turbine.id, n: nimm }
  }
  const freiInKammer = s.balance.kammerWasser - blau - inKammerJetzt
  if (s.runde > 1 && restwaerme >= 2 && !jetztStecken && s.handgriffe > 0 && freiInKammer > 0) {
    return { text: `Das Wasser reicht nicht für alle Wärme. ${restwaerme} bleiben in der Kammer liegen, und mehr als ${plaetze(s, kammer) - n(kammer, 'schwarz')} hält sie nicht aus. Trag Wasser nach.`, von: quelle?.id, nach: kammer.id }
  }
  if (s.runde > 1 && gefahr >= 0.05 && !jetztStecken && s.handgriffe > 0 && freiInKammer > 0) {
    return { text: `Schmelzgefahr ${Math.round(gefahr * 100)} %: Eine schlechte Verschleißkarte, und es wird warm. Mehr Wasser in der Kammer beruhigt alle.`, von: quelle?.id, nach: kammer.id }
  }
  if (!amNetz(s)) {
    if (s.runde === 1) {
      if (blau < 3) return { text: 'Erst Wasser: Tippe auf das Kühlbecken, dann auf die Kammer.', von: quelle?.id, nach: kammer.id }
      if (uran === 0) return { text: 'Jetzt Uran vom Kontrollstab in die Kammer. In eine Hand passen drei.', von: 'stab-1', nach: kammer.id }
      if (uran < 4 && s.handgriffe > 0) return { text: `Volllast sind 4 Uran. Hol noch ${4 - uran}.`, von: 'stab-1', nach: kammer.id, n: 4 - uran }
      if (blau < 6 && s.handgriffe > 0) return { text: 'Nimm noch Wasser als Reserve.', von: quelle?.id, nach: kammer.id }
      return { text: 'Mehr brauchst du nicht zu tun. Beende die Runde, dann arbeitet die Anlage von selbst.', knopf: 'runde' }
    }
    if (uran > 0 && blau < uran && freiInKammer > 0 && s.handgriffe > 0 && quelle) {
      return { text: 'In der Kammer fehlt Wasser. Nimm Wasser aus dem Becken oder dem Kondensator und trag es in die Kammer.', von: quelle.id, nach: kammer.id }
    }
    const aufTurbine = dampf(turbine)
    const danach = dreh + aufTurbine
    const fehlt = s.balance.syncDrehzahl - danach
    if (jetztStecken) {
      const zuviel = dreh - s.balance.syncDrehzahl
      if (zuviel === 0) return { text: 'Drehzahl 8, genau richtig. Trag den Netzstecker vom Generator ins Netz.', von: 'generator-1', nach: 'netz-1' }
      return {
        text: `Drehzahl ${dreh}, etwas schnell. Einstecken kostet den Generator ${zuviel} schwarze${zuviel === 1 ? 'n Chip' : ' Chips'}. Warten macht es selten besser.`,
        von: 'generator-1',
        nach: 'netz-1',
      }
    }
    if (aufTurbine > 0 && uran > 0 && blau < uran && freiInKammer > 0 && s.handgriffe > 0 && quelle) {
      return { text: 'In der Kammer fehlt Wasser. Nimm Wasser aus dem Becken oder dem Kondensator und trag es in die Kammer.', von: quelle.id, nach: kammer.id }
    }
    if (aufTurbine > 0 && danach === s.balance.syncDrehzahl) return { text: `Dreht mit ${dreh}, dazu ${aufTurbine} Dampf auf der Turbine: Nach dieser Runde steht sie auf 8.`, knopf: 'runde' }
    if (aufTurbine > 0 && fehlt > 0 && fehlt < uran && s.handgriffe > 0 && pruefe(s, 'uran', kammer.id, 'stab-1').max > 0) {
      return { text: `Nach dieser Runde dreht die Turbine mit ${danach}. Dann fehlt nur noch ${fehlt}, und dafür genügt ${fehlt} Uran. Leg ${uran - fehlt} zurück auf den Kontrollstab.`, von: kammer.id, nach: 'stab-1', n: Math.min(uran - fehlt, pruefe(s, 'uran', kammer.id, 'stab-1').max) }
    }
    if (aufTurbine > 0 && s.runde > 2) return { text: `Nach dieser Runde dreht die Turbine mit ${danach}. Das Ziel ist ${s.balance.syncDrehzahl}.`, knopf: 'runde' }
    if (aufTurbine > 0) return { text: `Der Dampf liegt auf der Turbine. Am Rundenende dreht jeder Dampf sie um 1 hoch, das Ziel ist 8. Beende die Runde.`, knopf: 'runde' }
    if (uran === 0) return { text: 'Ohne Uran keine Wärme, ohne Wärme kein Dampf.', von: 'stab-1', nach: kammer.id }
    return { text: 'Erst entsteht Dampf in der Kammer. Den trägst du danach zur Trommel. Beende die Runde.', knopf: 'runde' }
  }
  const will = bedarfJetzt(s, 1)
  const amStab = n(feld(s, 'stab-1') ?? kammer, 'uran')
  if (!kann.netz) {
    const satz = `Jeder Dampf ist jetzt 1 Strom und 1 Rubel. Nächste Runde will das Netz ${will}, also gehören jetzt ${will} Uran in die Kammer.`
    if (s.handgriffe > 0 && uran < will && amStab > 0) return { text: satz, von: 'stab-1', nach: kammer.id, n: will - uran }
    if (s.handgriffe > 0 && uran > will) return { text: satz, von: kammer.id, nach: 'stab-1', n: uran - will }
    return { text: `Was vom Bedarf abweicht, sammelt sich als Spannung. Über +${s.balance.spannungsgrenze} trennt das Netz, unter −${s.balance.spannungsgrenze} ist die Stadt dunkel.`, knopf: 'runde' }
  }
  if (s.handgriffe > 0 && uran > 0 && blau < uran && freiInKammer > 0 && quelle) {
    return { text: 'In der Kammer fehlt Wasser. Trag Wasser nach, sonst bleibt Wärme liegen.', von: quelle.id, nach: kammer.id }
  }
  if (!kann.kasse && s.schichtkasse >= 4 && s.rundenInSchicht >= 3 && !s.angefasst && gefahr < 0.1) {
    return {
      text: `Du wirst müde: noch ${s.handgriffe} Handgriff${s.handgriffe === 1 ? '' : 'e'}. Und ${s.schichtkasse} Rubel sind erst nach der Übergabe sicher. ${s.solo ? 'Übergib, ich passe eine Runde auf.' : 'Übergib.'}`,
      knopf: 'uebergabe',
    }
  }
  if (!kann.rost) {
    const t = kaputtestes(s)
    if (t && s.handgriffe > 0) return { text: `${t.name} hat einen schwarzen Chip. Er nimmt einen Platz weg. Trag ihn in den Fluss, der beschwert sich leise.`, von: t.id, nach: 'fluss-1' }
  }
  // Heute eingelegtes Uran wird erst übernächstes Mal Strom, also zwei Runden vorausrechnen.
  const uebernaechste = v.spannung + uran - will
  const vz = uebernaechste > 0 ? '+' : '−'
  if (Math.abs(uebernaechste) >= 3 && s.handgriffe > 0) {
    const satz = `Bleibt das so, steht die Spannung in zwei Runden bei ${vz}${Math.abs(uebernaechste)}.`
    if (uebernaechste > 0 && uran > 0 && pruefe(s, 'uran', kammer.id, 'stab-1').max > 0) return { text: `${satz} Leg Uran zurück auf den Kontrollstab.`, von: kammer.id, nach: 'stab-1', n: Math.min(uran, uebernaechste) }
    const uranVon = ['stab-1', 'lager-1'].find((id) => pruefe(s, 'uran', id, kammer.id).max > 0 && (id === 'lager-1' || amStab > 0))
    if (uebernaechste < 0 && uranVon) return { text: `${satz} Mehr Uran in die Kammer, und denk an das Wasser.`, von: uranVon, nach: kammer.id }
  }
  if (istEingefuehrt(s)) {
    return { text: 'Mehr weiß ich auch nicht. Ab jetzt steht hier, was gleich passiert. Tippe darauf, dann siehst du die Wege auf dem Plan.', knopf: 'runde' }
  }
  return null
}
