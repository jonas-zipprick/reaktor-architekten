import { balkenZwischen, nachbarn, seiteVon, teilPlan } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { elektrizitaetImSpiel, quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Mit 1 ist er Wasser, ab 2 ist er Dampf. Neues Wasser kommt aus dem Fluss ans Ufer. Am Rundenende geht er um 1 auf das höchste Uran daneben zu: Liegt er darunter, wird er wärmer, liegt er darüber, kühlt er ab. Uran wirkt nur über offene Kanten, nicht durch einen Wärmetauscher. Ohne Uran daneben gleicht er sich um 1 an Wasser daneben an, das 2 oder mehr abweicht, auch durch einen Wärmetauscher.',
  uran:
    'Ein Würfel, der beim Aufbau mit 1 aufs Brett kommt. Jedes Uran, das es erreicht, hebt es am Rundenende um 1: direkt daneben, oder über einen Stab, den beide berühren, wenn es weniger zeigt als der Stab. Über eine Lücke wirkt es nicht. Wird es nicht gehoben, fällt es auf 1. Fällt es von 2 oder mehr, oder steht es nach dem Rundenende auf 6, fällt ein Spaltprodukt daneben. Was über 6 hinausginge, fällt als Wärme daneben. Ein Stab daneben hält es auf, wenn es so viel oder mehr zeigt wie der Stab. Bewegen lässt es sich nur mit 1.',
  elektrizitaet:
    'Ein Würfel an einer Turbine. Neu kommt er mit 1 direkt neben einen Trafo. Jeder Dampfwürfel an derselben Turbine hebt ihn am Rundenende um 1. Liegt er an einem Trafo und zeigt mindestens 4 und mindestens die Netzlast, liefert er: Er sinkt um 1 und bringt so viele Rubel, wie die Netzlast zeigt. Über 6 gibt es Kabelbrand.',
  stab:
    'Ein Kontrollstab, ein grauer Würfel. Uran direkt daneben, das so viel oder mehr zeigt wie er, wird am Rundenende nicht gehoben und fällt auf 1. Zwei Uran, die ihn berühren, verbindet er: Uran, das weniger zeigt als er, hebt durch ihn hindurch das andere. Auf 1 hält er alles auf, auf 4 lässt er einen Reaktor bis 4 laufen. Verstellen kostet einen Handgriff. Er wird nie verseucht.',
  waerme:
    'Wärme, die aus übervollem Uran gefallen ist. Am Rundenende hebt sie das kälteste Wasser daneben um 1 und ist verbraucht, nur über offene Kanten. Ohne Wasser daneben bleibt sie liegen. Vom Ufer aus darf sie in den Fluss.',
  schwarz:
    'Ein schwarzer Chip belegt einen Platz. Kesselstein, Kabelbrand und Netzfehler dürfen vom Ufer aus in den Fluss, oder man trägt sie weg, am besten ins Endlager. Mit grüner Scheibe ist er ein Spaltprodukt: Es darf nicht in den Fluss und bleibt liegen, solange Uran daneben mehr als 1 zeigt. Es verseucht alles daneben.',
  trafo:
    'Der Trafo ist aufs Brett gedruckt. Am Rundenende will er einen Elektrizitätswürfel direkt daneben, der mindestens 4 und mindestens die Netzlast zeigt. Hat er einmal geliefert und findet später keinen, ist Blackout: Die Schichtkasse verliert so viele Rubel, wie die Netzlast zeigt. Neue Elektrizität kommt direkt neben einen Trafo.',
  netz: 'Das Netzteil ist fest aufs Brett gedruckt: fünf Verbraucher und die Netzlast. Seine Würfel wirft das Rundenende, niemand bewegt sie, und sie werden nie verseucht.',
}

export const prozent = (p: number): string => (p > 0 && p < 0.01 ? 'unter 1 %' : `${Math.round(p * 100)} %`)

export const ABLAGE_TEXT: Record<Ablage, string> = {
  fluss:
    'Aus dem Fluss holst du Wasser, so viel du willst. Liegt dort ein schwarzer Chip, bringt das Wasser ihn mit und wird beim ersten Kochen zu Kesselstein. Liegt dort eine grüne Scheibe, ist das Wasser verseucht. Wasser, Wärme und saubere schwarze Chips dürfen hinein. Je 3 Chips im Fluss kosten am Rundenende 1 Rubel. Der Fluss ist die Natur: Liegen dort mehr als 4 grüne Scheiben, wirft man sie am Rundenende wie Münzen. Zeigen mehr als 4 Kopf, ist die Partie verloren.',
  vorrat: 'Neue Elektrizität kommt mit 1 auf einen freien Platz direkt neben einem Trafo. Das kostet einen Handgriff. Es dürfen nur wenige Würfel zugleich im Spiel sein. Ein Würfel, der verschmort, zählt nicht mehr mit.',
  'kiste-uran': 'Beim Aufbau kommt alles Uran der Partie aufs Brett, mit 1. Mehr gibt es nicht. Leg es so, dass jedes Uran einen Stab auf 1 daneben hat oder kein anderes Uran erreicht.',
  'kiste-stab': 'Beim Aufbau kommen die Kontrollstäbe aufs Brett, mit einem Wert deiner Wahl. Ein Stab auf 1 neben gelagertem Uran hält es sicher.',
}

export const ABLAGE_TITEL: Record<Ablage, string> = {
  fluss: 'Fluss',
  vorrat: 'Neue Elektrizität',
  'kiste-uran': 'Kiste Uran',
  'kiste-stab': 'Kiste Stäbe',
}

export function stueckName(z: Stueck): string {
  if (z.teil === 'wasser') return z.wert >= 2 ? `Dampf ${z.wert}` : 'Wasser 1'
  if (z.teil === 'uran') return `Uran ${z.wert}`
  if (z.teil === 'elektrizitaet') return `Elektrizität ${z.wert}`
  if (z.teil === 'schwarz') return z.verseucht ? 'Spaltprodukt' : 'Schwarzer Chip'
  if (z.teil === 'stab') return `Kontrollstab ${z.wert}`
  if (z.teil === 'netz') return z.wert === 5 ? 'Netzlast' : 'Verbraucher'
  return { waerme: 'Wärme', trafo: 'Trafo' }[z.teil]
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
          ? `${elektrizitaetImSpiel(s)} von ${s.balance.elektrizitaet} Würfeln im Spiel.`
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
  if (b.turbinen.some((t) => t.includes(o))) lage.push('An seiner Ecke sitzt eine Turbine. Dampf hier hebt einen Elektrizitätswürfel an derselben Turbine.')
  if (b.endlager[o]) lage.push('Er gehört zum Endlager: sechs Plätze hinter einer Mauer mit zwei Löchern. Hier liegen Spaltprodukte am besten. Was am Loch liegt, verseucht den Platz davor.')
  if (b.lagerhof[o]) lage.push('Er gehört zum Lagerhof: vier Plätze hinter einer dichten Wand mit einem Loch. Hier liegt das Lager sicher, Uran mit 1 und Stäbe auf 1 daneben.')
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
  'Das Netz liegt als Brettteil auf dem Brett. Fünf Verbraucherwürfel werden am Ende jeder Runde neu geworfen. Ihr Durchschnitt, gerundet, ist die Sofortlast. Der Netzlastwürfel geht jede Runde um 1 auf sie zu, nie mehr. Die Netzlast bestimmt, was ein Trafo braucht: einen Elektrizitätswürfel mit mindestens 4 und mindestens der Netzlast. Er bringt so viele Rubel, wie die Netzlast zeigt. Zeigt ein Würfel am Trafo 3 oder mehr über der Netzlast, ist Überspannung: Er fällt auf 1, und ein Netzfehler fällt neben den Trafo.'
