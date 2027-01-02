import { nachbarn } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Die Augenzahl ist nur die Temperatur, nicht die Menge. Der Typ bleibt Wasser. Ab Temperatur 2 kann dasselbe Wasser die Turbine antreiben; die Turbinenregel nennt dieses Wasser Dampf. In der gewählten Richtung fliegt ein Wärmeteilchen ein Feld weiter. Liegt dort Wasser und ist das sendende Wasser wärmer, gibt es 1 ab und kühlt um 1. Ist das nächste Wasser gleich warm oder wärmer, passiert nichts. Wasser 6 nördlich von Wasser 1 wird bei Nord nach Süd 5 und 2. Bei Süd nach Nord fliegt das nördliche Teilchen nicht nach Süden. Ein leeres Feld wird nicht übersprungen.',
  uran:
    'Ein Würfel, der mit 1 beginnt. Auf der Lehranlage liegt er zuerst in der Kiste, sonst schon auf dem Brett. In der gewählten Richtung sendet er ein Neutron geradeaus. Das erste Uran auf dem Weg steigt um 1, höchstens bis 6. Steht es schon auf 6, gibt der Treffer einen Schadensmarker. Das sendende Uran bleibt stehen. Leere Felder, Wasser, Frequenz und Verbraucher halten das Neutron nicht auf. Trifft Uran kein Wasser, kühlt es nicht. An kälteres Wasser in Flugrichtung gibt Uran so viel Wärme ab, wie das Büro als Quellenwärme erlaubt, und sinkt um dieselbe Zahl, nicht unter 1. Hat es Wasser getroffen und kein Neutron abbekommen, kühlt es danach zusätzlich um 1, nicht unter 1. Jedes Uran, das in der Runde getroffen wurde, zählt für den Brennstoff. Bewegen darf man es bei jedem Wert.',
  elektrizitaet:
    'Ein Frequenzwürfel. Er startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl. Mehrere Verbraucher: die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Das gilt auch, wenn ein zurückgelegter Würfel neu gelegt wird. Zwei benachbarte Frequenzwürfel geben 1 weiter, wenn sie sich unterscheiden. Der höhere sinkt, der niedrigere steigt. Wasser ab 2 an der Turbine schießt in der gewählten Richtung ein Feld weit. Wasser und Frequenzwürfel müssen beide die Turbine berühren. Trifft der Schuss, gibt das Wasser einmal je Runde ab und der getroffene Frequenzwürfel steigt um 1. Danach trifft ein Verbraucher in der gewählten Richtung ein Feld weit. Trifft er einen Frequenzwürfel, steigt der Verbraucher um 1. Am Zugende würfelt er, bis ein Ergebnis niedriger ist als sein Wert, und behält dieses Ergebnis. Steht ein berührter Frequenzwürfel auf 1 oder 6, wird der Verbraucher zerstört.',
  stab:
    'Ein Kontrollstab, ein grauer Würfel. Fliegt ein Neutron durch ihn und zeigt das sendende Uran höchstens den Stabwert, fliegt es weiter. Zeigt das sendende Uran mehr als der Stab, hält der Stab das Neutron auf, und dahinter wird kein Uran getroffen. Der Stab kühlt Uran nicht mehr. Verstellen kostet einen Handgriff. Er wird nie verseucht.',
  netz: 'Ein Verbraucher, ein weißer Würfel. Er darf überall stehen. In der gewählten Richtung trifft er ein Feld weit. Liegt dort ein Frequenzwürfel, steigt der Verbraucher um 1. Ein leeres Feld wird nicht übersprungen. Der Frequenzwürfel bleibt. Wer so Leistung bezieht, legt seinen Wert von vor dem Treffer in die Schichtkasse. Sonst zahlt er nichts. Am Zugende würfelt jeder Verbraucher, bis ein Ergebnis niedriger ist als sein Wert, und behält dieses Ergebnis. Verbraucher 1 bleibt stehen. Berührt er danach eine Frequenz von 1 oder 6, wird er zerstört. Er wird nie verseucht.',
}

export const prozent = (p: number): string => (p > 0 && p < 0.01 ? 'unter 1 %' : `${Math.round(p * 100)} %`)

export const ABLAGE_TEXT: Record<Ablage, string> = {
  fluss:
    'Aus dem Fluss holst du Wasser, so viel du willst. Liegt dort eine grüne Scheibe, ist das Wasser verseucht. Wasser darf hinein. Der Fluss ist die Natur: Liegen dort mehr grüne Scheiben als die Umweltgrenze, wirft man sie am Rundenende wie Münzen. Zeigen mehr Kopf als die Grenze, ist die Partie verloren.',
  vorrat: 'Ein Frequenzwürfel. Er startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl, bei mehreren die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Ein zurückgelegter Würfel folgt beim neuen Legen derselben Regel. Das Legen kostet einen Handgriff.',
  'vorrat-verbraucher': 'Ein weiterer Verbraucher. Er kommt mit 3 auf einen freien Platz. Er muss keinen Frequenzwürfel berühren. Höchstens so viele Verbraucher, wie das Büro erlaubt, liegen zugleich auf dem Brett. Zerstörte kommen nicht zurück. Zurückgelegte behalten ihren Wert.',
  'kiste-uran': 'Auf der Lehranlage liegt das Uran zu Beginn in der Kiste, mit 1. Ein Legen kostet einen Handgriff. Mehr Uran gibt es nicht. In der gewählten Richtung sendet jedes Uran ein Neutron.',
  'kiste-stab': 'Auf der Lehranlage liegen die Kontrollstäbe zu Beginn in der Kiste. Beim Legen wählst du den Wert. Ein Stab hält ein Neutron nur auf, wenn das sendende Uran mehr zeigt als der Stab. Das Legen kostet einen Handgriff. Später kostet Verstellen einen Handgriff.',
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
  if (b.turbinen.includes(o) || nachbarn(b, o).some((q) => b.turbinen.includes(q))) lage.push('Hier steht eine Turbine oder ein Platz daneben. Wasser ab 2 schießt in der gewählten Richtung ein Feld weit. Trifft es einen Frequenzwürfel und berühren beide die Turbine, gibt das Wasser einmal je Runde ab und der Frequenzwürfel steigt um 1.')
  if (b.endlager[o]) lage.push('Er gehört zum Endlager. Es gelten die normalen Regeln.')
  if (b.lagerhof[o]) lage.push('Er gehört zum Lagerhof. Es gelten die normalen Regeln.')
  absaetze.push(...lage)
  const grund = z ? quelleGrund(s, o) : null
  return { titel: z ? stueckName(z) : 'Freier Platz', hinweis: s.phase === 'spiel' && grund ? grund : undefined, absaetze }
}

export const NETZ_TEXT =
  'Auf der Lehranlage liegen zu Beginn nur die Verbraucher auf dem Brett, in den vier Ecken. Uran und Stäbe kommen aus der Kiste, Wasser aus dem Fluss, der erste Frequenzwürfel aus dem Vorrat. Sonst liegt ein Frequenzwürfel mit 1 an der Turbine. Ein Verbraucher ohne Frequenz in Schubrichtung zahlt nichts. In der gewählten Richtung trifft er ein Feld weit. Trifft er einen Frequenzwürfel, steigt er um 1 und zahlt seinen Wert von vor dem Treffer. Am Zugende würfelt jeder Verbraucher, bis ein Ergebnis niedriger ist als sein Wert, und behält dieses Ergebnis. Danach zerstört eine Frequenz von 1 oder 6 jeden Verbraucher, der sie berührt. Sind alle zerstört, endet die Partie und wird normal abgerechnet.'
