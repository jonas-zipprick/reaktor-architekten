import { nachbarn } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Die Augenzahl ist nur die Temperatur, nicht die Menge. Der Typ bleibt Wasser. Ab Temperatur 2 kann dasselbe Wasser die Turbine antreiben; die Turbinenregel nennt dieses Wasser Dampf. Zwei benachbarte Wasser tauschen 1 Wärme, wenn der Unterschied mindestens 2 ist. 6 neben 1 wird 5 und 2. Der Ausgleich ändert den Typ nicht. 4 neben 3 bleibt stehen. Nach den Handgriffen bestimmt der W8 die Reihenfolge. Jede Kante kommt einmal dran, Änderungen gelten sofort.',
  uran:
    'Ein Würfel, der mit 1 beginnt. Auf der Lehranlage liegt er zuerst in der Kiste, sonst schon auf dem Brett. Zwei Uran direkt nebeneinander heben sich um 1, wenn ihre Kante drankommt. Über einen Stab über 1, den beide berühren, steigen sie höchstens bis zum Stabwert. Kann eines deshalb nicht steigen, geht der Anstieg auf das andere, höchstens bis zum Stabwert. Ohne Impuls kühlt Uran danach um 1, nicht unter 1. Auf 6 bleibt es stehen. Jeder weitere Heizimpuls gibt einen Schadensmarker. An kälteres Wasser gibt Uran je Kante so viel Wärme ab, wie das Büro als Quellenwärme erlaubt, und sinkt um dieselbe Zahl, nicht unter 1. Jedes Uran, das in der Runde gestiegen ist, zählt für den Brennstoff. Bewegen darf man es bei jedem Wert.',
  elektrizitaet:
    'Ein Frequenzwürfel. Er startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl. Mehrere Verbraucher: die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Das gilt auch, wenn ein zurückgelegter Würfel neu gelegt wird. Zwei benachbarte Frequenzwürfel geben 1 weiter, wenn sie sich unterscheiden. Der höhere sinkt, der niedrigere steigt. Wasser ab 2 auf der Turbine oder direkt daneben gibt einmal je Runde ab und hebt den niedrigsten Frequenzwürfel an derselben Turbine. Danach senkt ein Verbraucher die Frequenz um 1, aber nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste. Steht ein berührter Würfel danach auf 1 oder 6, wird der Verbraucher zerstört.',
  stab:
    'Ein Kontrollstab, ein grauer Würfel. Er ist eine Obergrenze: Zwei Uran, die ihn berühren, verbindet er, und jedes hebt das andere, aber keines steigt über den Stabwert. Kann ein Uran deshalb nicht steigen, geht der Anstieg auf das andere, höchstens bis zum Stabwert. Uran direkt nebeneinander hält er nicht auf. Auf 1 lässt er nichts durch. Verbundenes Uran kühlt, wenn der Stab niedriger ist als mindestens eines der Uran. Sonst bleibt es stehen. Wer durch den umgeleiteten Anstieg gestiegen ist, kühlt nicht, und die Wärmeabgabe nimmt diesen Anstieg in derselben Runde nicht zurück, auch wenn das hebende Uran schon mindestens den Stabwert zeigt. Verstellen kostet einen Handgriff. Er wird nie verseucht.',
  netz: 'Ein Verbraucher, ein weißer Würfel. Er darf überall stehen. Nur wenn er einen Frequenzwürfel berührt, würfelt er 1 bis 6. Direkt danach senkt er die Frequenz insgesamt um 1, aber nur wenn er mindestens eins niedriger ist als der Würfel. Berührt er mehrere höhere Würfel, sinkt nur der höchste, bei gleichem Wert der kleinere Platz. Gleiche Werte ändern nichts. Er hebt ihn nie. Wer mindestens einen Würfel senkt, legt seinen Wurf in die Schichtkasse. Sonst zahlt er nichts. Berührt er danach eine Frequenz von 1 oder 6, wird er zerstört. Er wird nie verseucht.',
}

export const prozent = (p: number): string => (p > 0 && p < 0.01 ? 'unter 1 %' : `${Math.round(p * 100)} %`)

export const ABLAGE_TEXT: Record<Ablage, string> = {
  fluss:
    'Aus dem Fluss holst du Wasser, so viel du willst. Liegt dort eine grüne Scheibe, ist das Wasser verseucht. Wasser darf hinein. Der Fluss ist die Natur: Liegen dort mehr grüne Scheiben als die Umweltgrenze, wirft man sie am Rundenende wie Münzen. Zeigen mehr Kopf als die Grenze, ist die Partie verloren.',
  vorrat: 'Ein Frequenzwürfel. Er startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl, bei mehreren die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Ein zurückgelegter Würfel folgt beim neuen Legen derselben Regel. Das Legen kostet einen Handgriff.',
  'vorrat-verbraucher': 'Ein weiterer Verbraucher. Er kommt mit 3 auf einen freien Platz. Er muss keinen Frequenzwürfel berühren. Höchstens so viele Verbraucher, wie das Büro erlaubt, liegen zugleich auf dem Brett. Zerstörte kommen nicht zurück. Zurückgelegte behalten ihren Wert.',
  'kiste-uran': 'Auf der Lehranlage liegt das Uran zu Beginn in der Kiste, mit 1. Ein Legen kostet einen Handgriff. Mehr Uran gibt es nicht. Zwei Uran, die sich erreichen, heben sich.',
  'kiste-stab': 'Auf der Lehranlage liegen die Kontrollstäbe zu Beginn in der Kiste. Beim Legen wählst du den Wert, ein Stab auf 1 verbindet nichts. Das Legen kostet einen Handgriff. Später kostet Verstellen einen Handgriff.',
}

export const ABLAGE_TITEL: Record<Ablage, string> = {
  fluss: 'Fluss',
  vorrat: 'Frequenz',
  'vorrat-verbraucher': 'Verbraucher',
  'kiste-uran': 'Kiste Uran',
  'kiste-stab': 'Kiste Stäbe',
}

export function stueckName(z: Stueck): string {
  if (z.teil === 'wasser') return `Wasser ${z.wert}`
  if (z.teil === 'uran') return `Uran ${z.wert}`
  if (z.teil === 'elektrizitaet') return `Frequenz ${z.wert}`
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
        ? `Im Fluss: ${s.fluss.gruen} grüne Scheiben.${naturRisiko(s.fluss.gruen, s.balance.umweltGrenze) > 0 ? ` Würfe die Natur jetzt, ginge die Partie mit ${prozent(naturRisiko(s.fluss.gruen, s.balance.umweltGrenze))} verloren.` : ''}`
        : o === 'vorrat'
          ? `${s.vorrat.netz} neue Frequenzwürfel und ${s.lager.frequenz.length} zurückgelegte.`
          : o === 'vorrat-verbraucher'
            ? `${s.vorrat.verbraucher} neue Verbraucher und ${s.lager.verbraucher.length} zurückgelegte.`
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
    if (z.verseucht) absaetze.push('Die grüne Scheibe darunter heißt: verseucht. Am Rundenende verseucht es die vier Nachbarn, außer Uran, Stäben und Verbrauchern.')
  } else absaetze.push('Ein freier Platz.')
  const lage: string[] = []
  if (b.kern[o]) lage.push('Er gehört zum aufgedruckten Reaktorkern. Der Rand des Kerns hält die Verseuchung nicht auf.')
  if (b.ufer[o]) lage.push('Er liegt in der untersten Reihe. Wasser hier kühlt am Rundenende um 1. Ist es verseucht, gelangt dabei eine grüne Scheibe in den Fluss.')
  if (b.turbinen.includes(o) || nachbarn(b, o).some((q) => b.turbinen.includes(q))) lage.push('Hier steht eine Turbine oder ein Platz daneben. Wasser ab 2 gibt einmal je Runde Wärme ab und hebt den niedrigsten Frequenzwürfel an derselben Turbine.')
  if (b.endlager[o]) lage.push('Er gehört zum Endlager. Es gelten die normalen Regeln.')
  if (b.lagerhof[o]) lage.push('Er gehört zum Lagerhof. Es gelten die normalen Regeln.')
  absaetze.push(...lage)
  const grund = z ? quelleGrund(s, o) : null
  return { titel: z ? stueckName(z) : 'Freier Platz', hinweis: s.phase === 'spiel' && grund ? grund : undefined, absaetze }
}

export const NETZ_TEXT =
  'Auf der Lehranlage liegen zu Beginn nur die Verbraucher auf dem Brett, in den vier Ecken. Uran und Stäbe kommen aus der Kiste, Wasser aus dem Fluss, der erste Frequenzwürfel aus dem Vorrat. Sonst liegt ein Frequenzwürfel mit 1 an der Turbine. Ein Verbraucher ohne Frequenz daneben würfelt nicht und zahlt nichts. Wer angeschlossen ist, würfelt zu Rundenbeginn. Nach der Ausbreitung senkt er die Frequenz um 1, aber nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste. Er zahlt nur, wenn er mindestens einen Würfel senkt. Danach zerstört eine Frequenz von 1 oder 6 jeden Verbraucher, der sie berührt. Sind alle zerstört, endet die Partie und wird normal abgerechnet.'
