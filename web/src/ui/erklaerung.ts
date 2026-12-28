import { balkenZwischen, nachbarn, seiteVon, teilPlan } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Mit 1 ist er Wasser, ab 2 ist er Dampf. Neues Wasser kommt aus dem Fluss ans Ufer. Am Rundenende geht er um 1 auf das höchste Uran daneben zu: Liegt er darunter, wird er wärmer, liegt er darüber, kühlt er ab. Uran wirkt nur über offene Kanten, nicht durch einen Wärmetauscher. Ohne Uran daneben gleicht er sich um 1 an Wasser daneben an, das 2 oder mehr abweicht, auch durch einen Wärmetauscher.',
  uran:
    'Ein Würfel, der beim Aufbau mit 1 aufs Brett kommt. Jedes Uran, das es erreicht, hebt es am Rundenende um 1: direkt daneben, oder über einen Stab, den beide berühren, wenn es weniger zeigt als der Stab. Über eine Lücke wirkt es nicht. Wird es nicht gehoben, fällt es auf 1. Fällt es von 2 oder mehr, oder steht es nach dem Rundenende auf 6, verbraucht es Brennstoff. Was über 6 hinausginge, geht als Wärme ins kälteste Wasser daneben. Nimmt kein Wasser sie auf, gibt es einen Schadensmarker. Bewegen lässt es sich nur mit 1.',
  elektrizitaet:
    'Ein Frequenzwürfel. Seine Zahl ist die Netzfrequenz. Der des Kraftwerks hat einen dunklen Ring und beginnt bei 1. Ein öffentlicher beginnt bei 3. Dampf hebt ihn um 1 je Dampf, höchstens bis 6, wenn er die Turbine berührt. Ein Verbraucher, der ihn berührt, zieht ihn um 1 zu seinem Wurf. Benachbarte Frequenzwürfel gleichen sich um 1 an, wenn sie um 2 oder mehr auseinanderliegen. Auf 1 oder 6 zerstört er jeden Verbraucher, der ihn berührt.',
  stab:
    'Ein Kontrollstab, ein grauer Würfel. Er ist eine Wand mit Schwelle: Zwei Uran, die ihn berühren, verbindet er, aber nur Uran, das weniger zeigt als er, hebt durch ihn hindurch das andere. Uran direkt nebeneinander hält er nicht auf. Auf 1 lässt er nichts durch, auf 4 lässt er ein Paar bis 4 laufen. Verstellen kostet einen Handgriff. Er wird nie verseucht.',
  schwarz:
    'Ein schwarzer Chip belegt einen Platz: Kesselstein. Er darf vom Ufer aus in den Fluss, oder man trägt ihn weg, am besten ins Endlager. Mit grüner Scheibe ist er verseucht: Dann darf er nicht in den Fluss, und er verseucht alles daneben.',
  netz: 'Ein Verbraucher, ein weißer Würfel. Er muss einen Frequenzwürfel berühren. Jede Runde würfelt er 1 bis 6, die Zahl kommt in die Schichtkasse, und er zieht jeden Frequenzwürfel, den er berührt, um 1 zu sich. Berührt er eine Frequenz von 1 oder 6, wird er sofort zerstört und kommt nicht zurück. Er wird nie verseucht.',
}

export const prozent = (p: number): string => (p > 0 && p < 0.01 ? 'unter 1 %' : `${Math.round(p * 100)} %`)

export const ABLAGE_TEXT: Record<Ablage, string> = {
  fluss:
    'Aus dem Fluss holst du Wasser, so viel du willst. Liegt dort ein schwarzer Chip, bringt das Wasser ihn mit und wird beim ersten Kochen zu Kesselstein. Liegt dort eine grüne Scheibe, ist das Wasser verseucht. Wasser und saubere schwarze Chips dürfen hinein. Ein voller Fluss kostet keine Rubel. Der Fluss ist die Natur: Liegen dort mehr als 4 grüne Scheiben, wirft man sie am Rundenende wie Münzen. Zeigen mehr als 4 Kopf, ist die Partie verloren.',
  vorrat: 'Ein öffentlicher Frequenzwürfel. Er kommt mit 3 auf einen freien Platz. Das kostet einen Handgriff. Auf die Lücke zwischen Kraftwerk und öffentlichem Netz darf er erst, wenn das Kraftwerk mindestens 3 zeigt.',
  'vorrat-werk': 'Ein Frequenzwürfel des Kraftwerks. Er kommt mit 1 auf einen freien Platz. Dampf hebt ihn nur, wenn er eine Turbine berührt. Auf die Lücke darf er erst, wenn das Kraftwerk mindestens 3 zeigt.',
  'vorrat-verbraucher': 'Ein weiterer Verbraucher. Er kommt mit 3 auf einen freien Platz, der einen Frequenzwürfel berührt. Höchstens 8 Verbraucher liegen zugleich auf dem Brett. Zerstörte kommen nicht zurück.',
  'kiste-uran': 'Beim Aufbau kommt alles Uran der Partie aufs Brett, mit 1. Mehr gibt es nicht. Leg es so, dass kein Uran ein anderes erreicht: nicht direkt daneben, und nicht über einen Stab über 1.',
  'kiste-stab': 'Beim Aufbau kommen die Kontrollstäbe aufs Brett, mit einem Wert deiner Wahl. Ein Stab auf 1 zwischen gelagertem Uran verbindet nichts.',
}

export const ABLAGE_TITEL: Record<Ablage, string> = {
  fluss: 'Fluss',
  vorrat: 'Öffentliche Frequenz',
  'vorrat-werk': 'Frequenz Kraftwerk',
  'vorrat-verbraucher': 'Verbraucher',
  'kiste-uran': 'Kiste Uran',
  'kiste-stab': 'Kiste Stäbe',
}

export function stueckName(z: Stueck): string {
  if (z.teil === 'wasser') return z.wert >= 2 ? `Dampf ${z.wert}` : 'Wasser 1'
  if (z.teil === 'uran') return `Uran ${z.wert}`
  if (z.teil === 'elektrizitaet') return z.werk ? `Kraftwerk ${z.wert}` : `Frequenz ${z.wert}`
  if (z.teil === 'schwarz') return z.verseucht ? 'Verseuchter Chip' : 'Schwarzer Chip'
  if (z.teil === 'stab') return `Kontrollstab ${z.wert}`
  return `Verbraucher ${z.wert}`
}

export interface Info {
  titel: string
  hinweis?: string
  absaetze: string[]
}

export function ortInfo(s: GameState, o: Ort): Info {
  if (typeof o === 'string') {
    const menge =
      o === 'fluss'
        ? `Im Fluss: ${s.fluss.schwarz} schwarze Chips, ${s.fluss.gruen} grüne Scheiben.${naturRisiko(s.fluss.gruen) > 0 ? ` Würfe die Natur jetzt, ginge die Partie mit ${prozent(naturRisiko(s.fluss.gruen))} verloren.` : ''}`
        : o === 'vorrat'
          ? `${s.vorrat.netz} öffentliche Frequenzwürfel im Vorrat.`
          : o === 'vorrat-werk'
            ? `${s.vorrat.werk} Frequenzwürfel des Kraftwerks im Vorrat.`
            : o === 'vorrat-verbraucher'
              ? `${s.vorrat.verbraucher} Verbraucher im Vorrat.`
              : o === 'kiste-uran'
            ? `Noch ${s.kiste.uran} Uran in der Kiste.`
            : `Noch ${s.kiste.stab} Stäbe in der Kiste.`
    return { titel: ABLAGE_TITEL[o], absaetze: [ABLAGE_TEXT[o], menge] }
  }
  const b = s.brett
  const z = s.plaetze[o]
  const absaetze: string[] = []
  if (z) {
    absaetze.push(TEIL_TEXT[z.teil])
    if (z.verseucht && z.teil !== 'schwarz') absaetze.push('Die grüne Scheibe darunter heißt: verseucht. Am Rundenende verseucht es alles direkt daneben, außer Uran, Stäben und dem Netz, solange keine Wand dazwischen liegt. Durch ein Loch geht es.')
    if (z.schmutzig) absaetze.push('Der schwarze Chip darunter kam aus dem Fluss. Kocht das Wasser zum ersten Mal, fällt er als Kesselstein daneben.')
  } else absaetze.push('Ein freier Platz.')
  const lage: string[] = []
  if (b.kern[o]) lage.push('Er gehört zum Reaktorkern. Der Rand des Kerns lässt keine Verseuchung nach außen.')
  if (b.ufer[o]) lage.push('Er liegt am Ufer. Wasser hier kühlt am Rundenende um 1. Ist es verseucht, gelangt dabei eine grüne Scheibe in den Fluss.')
  if (b.turbinen.some((t) => t.includes(o))) lage.push('An seiner Ecke sitzt eine Turbine. Dampf hier hebt einen Frequenzwürfel, der diese Turbine berührt.')
  if (b.endlager[o]) lage.push('Er gehört zum Endlager: sechs Plätze hinter einer Mauer mit zwei Löchern. Hier liegen schwarze Chips am besten. Was am Loch liegt, verseucht den Platz davor.')
  if (b.lagerhof[o]) lage.push('Er gehört zum Lagerhof: vier Plätze hinter einer dichten Wand mit einem Loch. Hier liegt das Lager sicher, Uran mit 1, ohne sich zu berühren, und Stäbe auf 1 dazwischen.')
  const balken = nachbarn(b, o).map((q) => balkenZwischen(b, o, q)).filter(Boolean)
  const dicht = balken.filter((x) => x === 'dicht').length
  const warm = balken.filter((x) => x === 'tauscher').length
  const loch = nachbarn(b, o).filter((q) => b.loecher.includes(o < q ? `${o}-${q}` : `${q}-${o}`)).length
  if (dicht) lage.push(`${dicht === 1 ? 'Eine dichte Wand' : `${dicht} dichte Wände`} am Rand: Dort geht nichts hindurch, keine Wärme, keine Verseuchung, und von Hand trägst du nur innerhalb einer Zone.`)
  if (warm) lage.push(`${warm === 1 ? 'Ein Wärmetauscher' : `${warm} Wärmetauscher`} am Rand: Nur Wasser heizt Wasser hindurch. Uranwirkung, Chips und Verseuchung gehen nicht hindurch.`)
  if (loch) lage.push(`${loch === 1 ? 'Ein Loch' : `${loch} Löcher`} in der Wand am Rand: Dort ist offen. Alles geht hindurch, auch die Verseuchung.`)
  const teil = b.teile.find((t) => o % b.breite >= t.x * 3 && o % b.breite < t.x * 3 + 3 && Math.floor(o / b.breite) >= t.y * 2 && Math.floor(o / b.breite) < t.y * 2 + 2)
  if (teil) {
    const seite = seiteVon(teil)
    lage.push(`Brettteil: ${teilPlan(teil.id)?.name ?? teil.id}, ${seite?.name === 'Lehrseite' ? 'Lehrseite' : `Seite ${seite?.name}`}. ${seite?.text ?? ''}`)
  }
  absaetze.push(...lage)
  const grund = z ? quelleGrund(s, o) : null
  return { titel: z ? stueckName(z) : 'Freier Platz', hinweis: (s.phase === 'spiel' || s.phase === 'aufbau') && grund ? grund : undefined, absaetze }
}

export const NETZ_TEXT =
  'Das Netzteil hat keine Wand. Zu Beginn liegen dort zwei öffentliche Frequenzwürfel mit 3 und Verbraucher mit 3, und eine Lücke trennt sie vom Frequenzwürfel des Kraftwerks mit 1. Wer diese 1 berührt, ist beim Start schon zerstört. Jede Runde würfeln die übrigen Verbraucher, die Summe kommt in die Schichtkasse, und jeder zieht die Frequenzwürfel, die er berührt, um 1 zu seinem Wurf. Benachbarte Frequenzwürfel gleichen sich um 1 an. Frequenz 1 oder 6 zerstört sofort jeden Verbraucher, der den Würfel berührt. Sind alle zerstört, endet die Partie und wird normal abgerechnet. Schadensmarker gibt es, wenn Uran über 6 hinaus will und kein Wasser daneben die Wärme aufnimmt. Beim letzten schmilzt der Kern.'
