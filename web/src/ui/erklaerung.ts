import { balkenZwischen, nachbarn, seiteVon, teilPlan } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Mit 1 ist er Wasser, ab 2 ist er Dampf. Am Rundenende geht er um 1 auf das höchste Uran daneben zu: Liegt er darunter, wird er wärmer, liegt er darüber, kühlt er ab. Ohne Uran daneben gleicht er sich um 1 an Wasser daneben an, das 2 oder mehr abweicht. Wärme geht auch durch Wärmebalken, nicht durch dichte Balken.',
  uran:
    'Ein Würfel, der immer mit 1 aufs Brett kommt. Jedes Uran, das es erreicht, hebt es am Rundenende um 1: direkt daneben und im Reaktorkern auch über leere Plätze hinweg, entlang der sechs Linien. Wird es nicht gehoben, fällt es auf 1. Fällt es von 2 oder mehr, oder steht es nach dem Rundenende auf 6, fällt ein Spaltprodukt daneben. Was über 6 hinausginge, fällt als Wärme daneben. Bewegen lässt es sich nur mit 1.',
  elektrizitaet:
    'Ein Würfel an einer Turbine. Jeder Dampfwürfel an derselben Turbine hebt ihn am Rundenende um 1. Liegt er an einem Trafo und zeigt mindestens 4 und mindestens die Netzlast, liefert er: Er sinkt um 1 und bringt so viele Rubel, wie die Netzlast zeigt. Über 6 gibt es Kabelbrand.',
  absorption:
    'Ein Absorber vom Kontrollstab. Uran direkt daneben wird am Rundenende nicht gehoben und fällt auf 1. Im Kern hält er außerdem die Linien auf, über die Uran anderes Uran hebt. Er wird nie verseucht.',
  waerme:
    'Wärme, die aus übervollem Uran gefallen ist. Am Rundenende hebt sie das kälteste Wasser daneben um 1 und ist verbraucht. Ohne Wasser daneben bleibt sie liegen. Sie darf in den Fluss.',
  schwarz:
    'Ein schwarzer Chip belegt einen Platz. Kesselstein, Kabelbrand und Netzfehler dürfen in den Fluss oder ins Endlager. Mit grüner Scheibe ist er ein Spaltprodukt: Das geht nur ins Endlager, und nur, wenn kein Uran daneben mehr als 1 zeigt.',
  trafo:
    'Der Trafo ist aufs Brett gedruckt. Am Rundenende will er einen Elektrizitätswürfel direkt daneben, der mindestens 4 und mindestens die Netzlast zeigt. Hat er einmal geliefert und findet später keinen, ist Blackout: Die Schichtkasse verliert so viele Rubel, wie die Netzlast zeigt.',
}

export const prozent = (p: number): string => (p > 0 && p < 0.01 ? 'unter 1 %' : `${Math.round(p * 100)} %`)

export const ABLAGE_TEXT: Record<Ablage, string> = {
  fluss:
    'Aus dem Fluss holst du Wasser, so viel du willst. Liegt dort ein schwarzer Chip, bringt das Wasser ihn mit und wird beim ersten Kochen zu Kesselstein. Liegt dort eine grüne Scheibe, ist das Wasser verseucht. Wasser, Wärme und saubere schwarze Chips dürfen hinein. Je 3 Chips im Fluss kosten am Rundenende 1 Rubel. Der Fluss ist die Natur: Liegen dort mehr als 4 grüne Scheiben, wirft man sie am Rundenende wie Münzen. Zeigen mehr als 4 Kopf, ist die Partie verloren.',
  lager: 'Das Zwischenlager hält das Uran der Partie. Mehr kommt nicht. Uran, das 1 zeigt, darf zurück.',
  stab: 'Der Kontrollstab hält die Absorber. Leg sie neben Uran, um es zu bremsen, und hol sie zurück, wenn es wieder steigen soll.',
  vorrat: 'Der Vorrat hält die Elektrizitätswürfel. Ein neuer zeigt 1. Verseuchte Würfel kommen nicht zurück.',
  endlager: 'Ins Endlager kommen schwarze Chips und Spaltprodukte. Es hat nur wenige Plätze. Aus dem Endlager holt niemand etwas zurück.',
}

export const ABLAGE_TITEL: Record<Ablage, string> = {
  fluss: 'Fluss',
  lager: 'Zwischenlager',
  stab: 'Kontrollstab',
  vorrat: 'Vorrat',
  endlager: 'Endlager',
}

export function stueckName(z: Stueck): string {
  if (z.teil === 'wasser') return z.wert >= 2 ? `Dampf ${z.wert}` : 'Wasser 1'
  if (z.teil === 'uran') return `Uran ${z.wert}`
  if (z.teil === 'elektrizitaet') return `Elektrizität ${z.wert}`
  if (z.teil === 'schwarz') return z.verseucht ? 'Spaltprodukt' : 'Schwarzer Chip'
  return { absorption: 'Absorption', waerme: 'Wärme', trafo: 'Trafo' }[z.teil]
}

export interface Info {
  titel: string
  hinweis?: string
  absaetze: string[]
}

export function ortInfo(s: GameState, o: Ort): Info {
  if (typeof o === 'string') {
    const menge = o === 'fluss' ? `Im Fluss: ${s.fluss.schwarz} schwarze Chips, ${s.fluss.gruen} grüne Scheiben.${naturRisiko(s.fluss.gruen) > 0 ? ` Würfe die Natur jetzt, ginge die Partie mit ${prozent(naturRisiko(s.fluss.gruen))} verloren.` : ''}` : o === 'lager' ? `Noch ${s.lager} Uran.` : o === 'stab' ? `Noch ${s.stab} Absorber.` : o === 'vorrat' ? `Noch ${s.vorrat} Würfel.` : `${s.endlager} von ${s.balance.endlager} Plätzen belegt.`
    return { titel: ABLAGE_TITEL[o], absaetze: [ABLAGE_TEXT[o], menge] }
  }
  const b = s.brett
  const z = s.plaetze[o]
  const absaetze: string[] = []
  if (z) {
    absaetze.push(TEIL_TEXT[z.teil])
    if (z.verseucht && z.teil !== 'schwarz') absaetze.push('Die grüne Scheibe darunter heißt: verseucht. Am Rundenende verseucht es alles direkt daneben, außer Uran und Absorbern, solange kein Balken dazwischen liegt.')
    if (z.schmutzig) absaetze.push('Der schwarze Chip darunter kam aus dem Fluss. Kocht das Wasser zum ersten Mal, fällt er als Kesselstein daneben.')
  } else absaetze.push('Ein freier Platz.')
  const lage: string[] = []
  if (b.kern[o]) lage.push('Er gehört zum Reaktorkern. Uran im Kern hebt Uran auch über leere Plätze hinweg. Der Rand des Kerns lässt keine Verseuchung nach außen.')
  if (b.ufer[o]) lage.push('Er liegt am Ufer. Wasser hier kühlt am Rundenende um 1. Ist es verseucht, gelangt dabei eine grüne Scheibe in den Fluss.')
  if (b.turbinen.some((t) => t.includes(o))) lage.push('An seiner Ecke sitzt eine Turbine. Dampf hier hebt einen Elektrizitätswürfel an derselben Turbine.')
  const balken = nachbarn(b, o).map((q) => balkenZwischen(b, o, q)).filter(Boolean)
  const dicht = balken.filter((x) => x === 'dicht').length
  const warm = balken.filter((x) => x === 'waerme').length
  if (dicht) lage.push(`${dicht === 1 ? 'Ein dichter Balken' : `${dicht} dichte Balken`} am Rand: Dort geht nichts hindurch, keine Wärme, keine Verseuchung, und von Hand trägst du nur innerhalb einer Zone.`)
  if (warm) lage.push(`${warm === 1 ? 'Ein Wärmebalken' : `${warm} Wärmebalken`} am Rand: Wärme geht hindurch, Chips, Uranwirkung und Verseuchung nicht.`)
  const teil = b.teile.find((t) => o % b.breite >= t.x * 3 && o % b.breite < t.x * 3 + 3 && Math.floor(o / b.breite) >= t.y * 2 && Math.floor(o / b.breite) < t.y * 2 + 2)
  if (teil) {
    const seite = seiteVon(teil)
    lage.push(`Brettteil: ${teilPlan(teil.id)?.name ?? teil.id}, ${seite?.name === 'Lehrseite' ? 'Lehrseite' : `Seite ${seite?.name}`}. ${seite?.text ?? ''}`)
  }
  absaetze.push(...lage)
  const grund = z ? quelleGrund(s, o) : null
  return { titel: z ? stueckName(z) : 'Freier Platz', hinweis: s.phase === 'spiel' && grund ? grund : undefined, absaetze }
}

export const NETZ_TEXT =
  'Fünf Verbraucherwürfel werden am Ende jeder Runde neu geworfen. Ihr Durchschnitt, gerundet, ist die Sofortlast. Der Netzlastwürfel geht jede Runde um 1 auf sie zu, nie mehr. Die Netzlast bestimmt, was ein Trafo braucht: einen Elektrizitätswürfel mit mindestens 4 und mindestens der Netzlast. Er bringt so viele Rubel, wie die Netzlast zeigt. Zeigt ein Würfel am Trafo 3 oder mehr über der Netzlast, ist Überspannung: Er fällt auf 1, und ein Netzfehler fällt neben den Trafo.'
