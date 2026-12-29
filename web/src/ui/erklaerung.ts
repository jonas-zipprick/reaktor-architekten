import { balkenZwischen, nachbarn, seiteVon, teilPlan } from '../game/brett.ts'
import { naturRisiko } from '../game/runde.ts'
import { quelleGrund } from '../game/zuege.ts'
import type { Ablage, GameState, Ort, Stueck, Teil } from '../game/types.ts'

export const TEIL_TEXT: Record<Teil, string> = {
  wasser:
    'Ein Würfel. Mit 1 ist er Wasser, ab 2 ist er Dampf. Neues Wasser kommt aus dem Fluss auf jeden freien Platz. Am Rundenende hebt Uran berührtes Wasser höchstens bis auf den eigenen Wert, aber nur wenn das Uran höher ist als das Wasser. Uran 6 neben Wasser 1 setzt das Wasser auf 6. Uran 1 hebt Wasser 1 nicht. Uran senkt Wasser nie. Gibt es Wärme ab, sinkt es um die Stufen, um die die berührten Wasserwürfel steigen, nicht unter 1. Uran 4, das zwei Wärme abgibt, wird Uran 2. Ohne Abgabe bleibt der Wert. Die Erhöhung gilt einmal und verteilt sich auf mehrere niedrigere Wasser so gleichmäßig wie möglich. Danach läuft die Änderung durch das Wasser weiter, auch durch einen Wärmetauscher, in einem Zug aber nur zum direkt angrenzenden Wasser. Im nächsten Zug kann der neu erwärmte Würfel einen Platz weitergeben. Ein Würfel ändert sich in einer Welle höchstens einmal. Erwärmt ein Wasser dabei ein benachbartes Wasser, kühlt es selbst um die Stufen, um die der Nachbar wirklich steigt, bei mehreren Nachbarn um die Summe, nicht unter 1. Die Wärme wandert. Wasser 4 neben Wasser 1 wird 3, der Nachbar 2. Uran wirkt nur über offene Kanten, nicht durch einen Wärmetauscher. An der Turbine gibt Dampf Wärme ab und hebt die Frequenz. Nur eine Erhöhung startet danach eine Wasserwelle. Sinkt Dampf an der Turbine oder kühlt Wasser am Ufer, bleibt der Nachbar stehen.',
  uran:
    'Ein Würfel, der mit 1 beginnt. Auf der Lehranlage liegt er zuerst in der Kiste, sonst schon auf dem Brett. Jedes Uran, das es erreicht, hebt es um 1: direkt daneben, oder über einen Stab über 1, den beide berühren. Über den Stab steigt Uran nicht über den Stabwert. Kann es deshalb nicht steigen, geht der Anstieg auf das andere verbundene Uran, höchstens bis zum Stabwert. Ohne Impuls kühlt es um 1, nicht unter 1. Über einen Stab verbunden kühlt es, wenn der Stab niedriger ist als mindestens eines der verbundenen Uran. Ist der Stab nicht niedriger als die Uranwürfel, bleibt es stehen. Wer durch den umgeleiteten Anstieg gestiegen ist, kühlt nicht, und die Wärmeabgabe nimmt diesen Anstieg in derselben Runde nicht zurück, auch wenn das hebende Uran schon mindestens den Stabwert zeigt. Auf 6 bleibt es stehen. Jeder weitere Heizimpuls gibt einen Schadensmarker. Am Maximum geht die Wärme nicht ins Wasser. Sonst sinkt Uran um die Wärme, die es an berührtes Wasser abgibt. Jedes Uran mit mindestens einem Impuls zählt für den Brennstoff. Bewegen darf man es bei jedem Wert.',
  elektrizitaet:
    'Ein Frequenzwürfel. Er startet bei 1. Berührt er beim Legen direkt einen Verbraucher, übernimmt er dessen Zahl. Mehrere Verbraucher: die höchste. Ein Frequenzwürfel daneben ändert den Startwert nicht. Das gilt auch, wenn ein zurückgelegter Würfel neu gelegt wird. Dampf an einer Turbine hebt den niedrigsten Frequenzwürfel, der auf einem der drei Plätze dieser Turbine liegt. Ein Würfel daneben steigt dadurch nicht. Von den erhöhten Würfeln läuft sofort eine Frequenzwelle, in einem Zug aber nur zum direkt angrenzenden Frequenzwürfel. Im nächsten Zug kann der neu erhöhte Würfel einen Platz weitergeben. Danach senkt ein Verbraucher die Frequenz insgesamt um 1, aber nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste. Gleiche Werte ändern nichts. Er hebt ihn nie. Diese Senkung startet keine Frequenzwelle. Der Nachbar bleibt unverändert. Ein Würfel ändert sich in einer Welle höchstens einmal. Erhöht ein Frequenzwürfel dabei einen Nachbarn, sinkt er selbst um die Stufen, um die der Nachbar wirklich steigt, bei mehreren Nachbarn um die Summe, nicht unter 1. Frequenz 4 neben Frequenz 1 wird 3 und 2. Steht ein berührter Würfel danach auf 1 oder 6, wird der Verbraucher zerstört.',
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
  if (z.teil === 'wasser') return z.wert >= 2 ? `Dampf ${z.wert}` : 'Wasser 1'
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
    if (z.verseucht) absaetze.push('Die grüne Scheibe darunter heißt: verseucht. Am Rundenende verseucht es alles direkt daneben, außer Uran, Stäben und Verbrauchern, solange keine Wand und kein Wärmetauscher dazwischen liegt. Durch ein Loch geht es.')
  } else absaetze.push('Ein freier Platz.')
  const lage: string[] = []
  if (b.kern[o]) lage.push('Er gehört zum aufgedruckten Reaktorkern. Der Rand des Kerns hält die Verseuchung nicht auf.')
  if (b.ufer[o]) lage.push('Er liegt in der untersten Reihe. Wasser hier kühlt am Rundenende um 1. Ist es verseucht, gelangt dabei eine grüne Scheibe in den Fluss.')
  if (b.turbinen.some((t) => t.includes(o))) lage.push('An seiner Ecke sitzt eine Turbine. Dampf hier hebt einen Frequenzwürfel, der auf einem der drei Plätze dieser Turbine liegt, wenn die Frequenz noch Platz hat.')
  if (b.endlager[o]) lage.push('Er gehört zum Endlager. Es gelten die normalen Regeln. Die Mauer mit den Löchern schirmt ab.')
  if (b.lagerhof[o]) lage.push('Er gehört zum Lagerhof. Es gelten die normalen Regeln. Die Wand mit dem Loch schirmt ab.')
  const balken = nachbarn(b, o).map((q) => balkenZwischen(b, o, q)).filter(Boolean)
  const dicht = balken.filter((x) => x === 'dicht').length
  const warm = balken.filter((x) => x === 'tauscher').length
  const loch = nachbarn(b, o).filter((q) => b.loecher.includes(o < q ? `${o}-${q}` : `${q}-${o}`)).length
  if (dicht) lage.push(`${dicht === 1 ? 'Eine dichte Wand' : `${dicht} dichte Wände`} am Rand: Dort geht nichts hindurch, keine Wärme, keine Verseuchung, und von Hand trägst du nur innerhalb einer Zone.`)
  if (warm) lage.push(`${warm === 1 ? 'Ein Wärmetauscher' : `${warm} Wärmetauscher`} am Rand: Die Wasserwelle läuft hindurch. Uranwirkung, Chips und Verseuchung gehen nicht hindurch.`)
  if (loch) lage.push(`${loch === 1 ? 'Ein Loch' : `${loch} Löcher`} in der Wand am Rand: Dort ist offen. Alles geht hindurch, auch die Verseuchung.`)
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
  'Das Netzteil hat keine Wand. Auf der Lehranlage liegen zu Beginn nur die Verbraucher auf dem Brett. Uran und Stäbe kommen aus der Kiste, Wasser aus dem Fluss, der erste Frequenzwürfel aus dem Vorrat. Sonst liegt ein Frequenzwürfel mit 1 an einer Turbine, getrennt von den Verbrauchern. Auf der Lehranlage liegen zwei Verbraucher im Endlager und zwei weiter unten, sonst auf dem Netzteil. Ein Verbraucher ohne Frequenz daneben würfelt nicht und zahlt nichts. Wer angeschlossen ist, würfelt und senkt die Frequenz insgesamt um 1, aber nur wenn er mindestens eins niedriger ist. Berührt er mehrere höhere Würfel, sinkt nur der höchste. Gleiche Werte ändern nichts. Er hebt sie nie. Die Senkung läuft nicht als Welle weiter. Er zahlt nur, wenn er mindestens einen Würfel senkt. Danach zerstört eine Frequenz von 1 oder 6 jeden Verbraucher, der sie berührt. Sind alle zerstört, endet die Partie und wird normal abgerechnet.'
