import { abdampf, amNetz, dampf, eins, feld, frisch, freiWasser, heil, n, wasser } from '../game/anlage.ts'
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
  /** Die Einführung will den Kopplungsregler auf der Turbine. */
  schalter?: boolean
}

/** Was der Spieler schon einmal getan hat. Folgt aus der Partie und übersteht damit Neuladen und Rückgängig. */
const kannSchon = (s: GameState) => ({
  netz: s.stats.bedarf > 0,
  kasse: s.stats.schichtBuch.length > 0,
})

/** Alles Wichtige kam einmal vor, Wassili hält sich ab jetzt heraus. */
export const istEingefuehrt = (s: GameState): boolean => Object.values(kannSchon(s)).every(Boolean)

const kaputtestes = (s: GameState): Tile | undefined =>
  s.tiles
    .filter((t) => t.kind !== 'fluss' && t.kind !== 'endlager' && t.kind !== 'filter' && t.kind !== 'kammer' && n(t, 'schwarz') > 0)
    .sort((a, b) => n(b, 'schwarz') - n(a, 'schwarz'))[0]

function flussSchmutzig(s: GameState): boolean {
  const fluss = feld(s, 'fluss-1')
  return Boolean(fluss && (n(fluss, 'schwarz') > 0 || n(fluss, 'gruen') > 0))
}

function wasserQuelle(s: GameState, kammer: Tile, nurSauber = false): Tile | undefined {
  return ['turbine-1', 'kondensator-1', 'becken-1', 'fluss-1'].map((id) => feld(s, id)).find((t) => {
    if (!t || !(t.kind === 'fluss' || wasser(t) > 0) || pruefe(s, 'wasser', t.id, kammer.id).max <= 0) return false
    if (nurSauber && t.kind === 'fluss' && flussSchmutzig(s)) return false
    return true
  })
}

/** Hitze, die am Rundenende kommt. Ungewürfeltes Uran zählt höchstens mit 3. */
function naechsteHitze(s: GameState, kammer: Tile): number {
  const uran = n(kammer, 'uran')
  if (uran <= 0) return n(kammer, 'waerme')
  const zahlen = kammer.uranWurf ?? []
  let augen = 0
  for (let i = 0; i < uran; i++) augen += zahlen[i] && zahlen[i] > 0 ? zahlen[i] : 3
  return Math.max(0, s.kritikalitaet + augen - n(kammer, 'absorption'))
}

function stabId(s: GameState): string {
  return s.tiles.find((t) => t.kind === 'stab')?.id ?? 'stab-1'
}

/**
 * Der nächste sinnvolle Satz für die Lehranlage. Folgt dem Zustand statt einem Drehbuch,
 * damit Abweichungen die Einführung nicht aus dem Tritt bringen.
 */
export function tipp(s: GameState, gefahr = risiko(s)): Tipp | null {
  if (s.phase !== 'spiel') return null
  const kann = kannSchon(s)
  const kammer = eins(s, 'kammer')
  const turbine = eins(s, 'turbine')
  const lager = eins(s, 'lager')
  const uran = n(kammer, 'uran')
  const blau = wasser(kammer) + dampf(kammer)
  const dreh = n(turbine, 'dreh')
  const quelle = wasserQuelle(s, kammer)
  const v = vorschau(s)
  const stab = feld(s, stabId(s))

  if (mussUebergeben(s)) {
    return { text: 'Deine Hände zittern, kein Handgriff übrig. Die Schicht ist vorbei. Übergib.', knopf: 'uebergabe' }
  }
  if (v.geschmolzen && s.handgriffe > 0) {
    if (stab && n(stab, 'absorption') > 0 && pruefe(s, 'absorption', stab.id, kammer.id).max > 0) {
      return { text: 'Halt. So schmilzt der Kern noch diese Runde. Leg Absorption auf den Reaktor.', von: stab.id, nach: kammer.id }
    }
    if (uran > 0 && pruefe(s, 'uran', kammer.id, lager.id).max > 0) {
      return { text: 'Halt. So schmilzt der Kern noch diese Runde. Hol Uran zurück ins Zwischenlager.', von: kammer.id, nach: lager.id }
    }
    const rettung = wasserQuelle(s, kammer, true)
    if (rettung && pruefe(s, 'wasser', rettung.id, kammer.id).max > 0) {
      return { text: 'Halt. So schmilzt der Kern noch diese Runde. Trag Wasser hinein.', von: rettung.id, nach: kammer.id, n: Math.min(3, pruefe(s, 'wasser', rettung.id, kammer.id).max) }
    }
  }

  if (!kann.kasse && kann.netz && s.rundenInSchicht >= 3 && !s.angefasst && gefahr < 0.1) {
    return {
      text: `Die Schichtkasse hat ${s.schichtkasse} Rubel, sicher sind sie erst nach der Übergabe. ${s.solo ? 'Übergib, ich passe eine Runde auf.' : 'Übergib.'}`,
      knopf: 'uebergabe',
    }
  }

  const nass = wasser(turbine)
  if (nass > 0 && s.handgriffe > 0) {
    if (pruefe(s, 'wasser', turbine.id, kammer.id).max > 0) {
      return { text: 'Der Würfel hat die Turbine gedreht und zeigt 1. Er ist schon Wasser. Trag ihn in die Kammer.', von: turbine.id, nach: kammer.id, n: Math.min(3, nass, pruefe(s, 'wasser', turbine.id, kammer.id).max) }
    }
    const kond = feld(s, 'kondensator-1')
    if (kond && pruefe(s, 'wasser', turbine.id, kond.id).max > 0) {
      return { text: 'Der Würfel zeigt 1 und ist schon Wasser. In der Kammer ist kein Platz. Trag ihn in den Kondensator.', von: turbine.id, nach: kond.id, n: Math.min(3, nass) }
    }
    return { text: 'Der Würfel zeigt 1 und ist schon Wasser. Trag ihn in den Fluss, sonst bleibt die Turbine belegt.', von: turbine.id, nach: 'fluss-1', n: Math.min(3, nass) }
  }
  const abd = abdampf(turbine)
  if (abd > 0 && s.handgriffe > 0) {
    const kond = feld(s, 'kondensator-1')
    if (kond && pruefe(s, 'dampf', turbine.id, kond.id).max > 0) {
      return { text: 'Dieser Dampf zeigt noch mehr als 1. Trag ihn in den Kondensator. Er behält dort seine Zahl, erst am Rundenende zeigt er 1 weniger und ist bei 1 wieder Wasser.', von: turbine.id, nach: kond.id, n: Math.min(3, abd) }
    }
    return { text: 'Im Kondensator ist kein Platz. Blas den Dampf in den Fluss. Das Wasser ist dann verloren.', von: turbine.id, nach: 'fluss-1', n: Math.min(3, abd) }
  }

  const inKammer = dampf(kammer)
  if (inKammer > 0 && s.handgriffe > 0 && pruefe(s, 'dampf', kammer.id, turbine.id).max > 0 && !(s.runde === 1 && uran === 0)) {
    const nimm = Math.min(3, inKammer, pruefe(s, 'dampf', kammer.id, turbine.id).max)
    return { text: 'Aus dem Wasser ist Dampf geworden. Trag den Dampf auf die Turbine.', von: kammer.id, nach: turbine.id, n: Math.max(1, nimm) }
  }

  const augen = (kammer.uranWurf ?? []).reduce((a, w) => a + w, 0)
  if (stab && n(kammer, 'absorption') > 0 && s.handgriffe > 0 && !v.geschmolzen && pruefe(s, 'absorption', kammer.id, stab.id).max > 0) {
    const rest = n(kammer, 'absorption') - 1
    const danach = uran === 0 ? 0 : Math.max(0, s.kritikalitaet + Math.max(augen, 1) - rest)
    const traegt = wasser(kammer) + Math.max(0, heil(s, kammer) - 1)
    if (danach <= traegt && danach <= heil(s, kammer)) {
      return { text: 'Die Gefahr ist vorbei. Trag die Absorption zurück auf den Kontrollstab, sonst bleibt der Balken unten und es entsteht kein Dampf.', von: kammer.id, nach: stab.id, n: 1 }
    }
  }
  const hitze = naechsteHitze(s, kammer)
  const platz = heil(s, kammer)
  const mussWasser = Math.max(0, hitze - Math.max(0, platz - 1))
  const sauber = wasserQuelle(s, kammer, true)
  const wasserSoll = s.runde === 1
    ? (n(kammer, 'waerme') > 0 || uran > 0 ? 2 : 1)
    : uran > 0 || n(kammer, 'waerme') > 0
      ? Math.min(freiWasser(s, kammer) + wasser(kammer), Math.max(mussWasser, sauber ? Math.min(6, Math.max(1, hitze)) : mussWasser))
      : 1
  const wasserVon = sauber
  if ((uran > 0 || n(kammer, 'waerme') > 0) && wasser(kammer) < wasserSoll && s.handgriffe > 0 && wasserVon) {
    const nimm = Math.min(wasserSoll - wasser(kammer), pruefe(s, 'wasser', wasserVon.id, kammer.id).max)
    if (nimm > 0) {
      const kondensator = feld(s, 'kondensator-1')
      const kondDampf = kondensator ? dampf(kondensator) > 0 : false
      const woher = wasserVon.kind === 'fluss'
        ? (kondDampf
          ? 'Im Kondensator liegt noch Dampf. Wasser wird er erst nach dem Rundenende. Nimm es aus dem Fluss. Was dort schwimmt, kommt mit.'
          : 'Im Kondensator ist kein Wasser mehr. Nimm es aus dem Fluss. Was dort schwimmt, kommt mit.') : wasserVon.kind === 'turbine' ? 'Auf der Turbine liegt Wasser, der Würfel zeigt 1.' : wasserVon.kind === 'kondensator' ? 'Nimm das Wasser aus dem Kondensator.' : 'Trag Wasser nach.'
      return { text: n(kammer, 'waerme') > 0 ? `In der Kammer liegt noch Wärme. ${woher}` : `In der Kammer fehlt Wasser. Ohne Wasser bleibt die Hitze liegen. ${woher}`, von: wasserVon.id, nach: kammer.id, n: nimm }
    }
  }

  if (s.handgriffe > 0 && uran > 0 && hitze > platz && stab && n(stab, 'absorption') > 0 && pruefe(s, 'absorption', stab.id, kammer.id).max > 0) {
    return { text: 'Die nächste Hitze passt nicht mehr auf die freien Plätze. Leg Absorption auf den Reaktor.', von: stab.id, nach: kammer.id, n: 1 }
  }

  if (!amNetz(s) && (s.achtErreicht || dreh >= s.balance.syncDrehzahl)) {
    return { text: `Drehzahl ${dreh}. Schieb den Kopplungsregler auf der Turbine nach rechts.`, schalter: true }
  }
  if (amNetz(s) && s.handgriffe > 0 && n(feld(s, 'netz-1') ?? turbine, 'strom') < (s.bedarf[0] ?? 1) && dreh > 0) {
    const netz = feld(s, 'netz-1')
    const fehlt = Math.max(0, (s.bedarf[0] ?? 1) - n(netz ?? turbine, 'strom'))
    if (fehlt > 0 && dreh > 0 && pruefe(s, 'strom', turbine.id, 'netz-1').max > 0) {
      const nimm = Math.min(3, fehlt, dreh, pruefe(s, 'strom', turbine.id, 'netz-1').max)
      return { text: `Gekoppelt. Nimm ${nimm} Elektrizitätschip${nimm === 1 ? '' : 's'} von der Turbine und trag ${nimm === 1 ? 'ihn' : 'sie'} zum Netz. Jeder Chip senkt die Drehzahl um 1.`, von: turbine.id, nach: 'netz-1', n: nimm }
    }
  }

  if (!amNetz(s)) {
    if (s.runde === 1) {
      const schonDa = blau + dampf(turbine) + (feld(s, 'trommel-1') ? dampf(feld(s, 'trommel-1')!) : 0)
      if (schonDa < 2 && quelle) {
        const nimm = Math.min(2 - schonDa, pruefe(s, 'wasser', quelle.id, kammer.id).max)
        if (nimm > 0) {
          const text = schonDa === 0
            ? (quelle.kind === 'kondensator' ? 'Im Kondensator liegt sauberes Wasser. Nimm 2 und trag sie in die Kammer.' : 'Erst Wasser: Tippe auf das Wasser, dann auf die Kammer. Nimm gleich 2.')
            : (quelle.kind === 'kondensator' ? 'Trag noch das fehlende Wasser aus dem Kondensator in die Kammer.' : 'Trag noch das fehlende Wasser in die Kammer.')
          return { text, von: quelle.id, nach: kammer.id, n: nimm }
        }
      }
      if (uran === 0 && n(lager, 'uran') > 0) return { text: 'Uran liegt im Zwischenlager und tut dort nichts. Trag 1 in die Kammer. Dort wird es gewürfelt.', von: lager.id, nach: kammer.id, n: 1 }
      const ersteAugen = (kammer.uranWurf ?? []).reduce((a, w) => a + w, 0)
      if (ersteAugen > blau && quelle && s.handgriffe > 0 && pruefe(s, 'wasser', quelle.id, kammer.id).max > 0) {
        const nimm = Math.min(ersteAugen - blau, pruefe(s, 'wasser', quelle.id, kammer.id).max)
        return { text: `Das Uran zeigt ${ersteAugen}. Trag noch ${nimm} Wasser in die Kammer, sonst bleibt Hitze liegen.`, von: quelle.id, nach: kammer.id, n: nimm }
      }
      return { text: 'Mehr brauchst du nicht zu tun. Beende die Runde. Das Wasser zeigt 1. Der Uranwürfel darüber erhitzt zuerst den Würfel unter sich, ab 2 wird daraus Dampf.', knopf: 'runde' }
    }
    if (uran === 0 && wasser(kammer) > 0 && s.kritikalitaet + 3 - n(kammer, 'absorption') <= heil(s, kammer) && n(lager, 'uran') > 0 && s.handgriffe > 0 && pruefe(s, 'uran', lager.id, kammer.id).max > 0) {
      return { text: 'In der Kammer liegt kein Uran. Trag 1 aus dem Zwischenlager hinein.', von: lager.id, nach: kammer.id, n: 1 }
    }
    if (frisch(turbine) > 0) return { text: `Dampf liegt auf der Turbine. Am Rundenende dreht er sie hoch. Zum Koppeln braucht sie Drehzahl ${s.balance.syncDrehzahl}.`, knopf: 'runde' }
    if (uran === 0) return { text: 'Ohne Uran in der Kammer bleibt der Balken auf 0, und es entsteht keine Wärme.', von: lager.id, nach: kammer.id, n: 1 }
    return { text: 'Am Rundenende erhitzt der Uranwürfel darüber zuerst den Würfel unter sich. Ab 2 wird daraus Dampf. Beende die Runde.', knopf: 'runde' }
  }

  if (!kann.netz) {
    if (s.handgriffe > 0 && uran > 0 && wasser(kammer) < Math.max(1, hitze) && sauber) {
      const nimm = Math.min(Math.max(1, hitze) - wasser(kammer), pruefe(s, 'wasser', sauber.id, kammer.id).max)
      if (nimm > 0) return { text: 'Das Werk ist am Netz. Füll zuerst Wasser nach, sonst bleibt die nächste Hitze liegen.', von: sauber.id, nach: kammer.id, n: nimm }
    }
    return { text: 'Jeder Elektrizitätschip im Netz ist 1 Strom und 1 Rubel. Danach zeigt der Dampfwürfel 1 und ist wieder Wasser. Trag ihn zurück in die Kammer.', knopf: 'runde' }
  }
  if (s.handgriffe > 0 && gefahr >= 0.05 && stab && n(stab, 'absorption') > 0 && pruefe(s, 'absorption', stab.id, kammer.id).max > 0) {
    return { text: `Schmelzgefahr ${Math.round(gefahr * 100)} %. Leg Absorption auf den Reaktor.`, von: stab.id, nach: kammer.id, n: 1 }
  }
  if (s.handgriffe > 0 && gefahr >= 0.05 && wasser(kammer) < mussWasser && sauber) {
    const nimm = Math.min(mussWasser - wasser(kammer), pruefe(s, 'wasser', sauber.id, kammer.id).max)
    if (nimm > 0) return { text: `Schmelzgefahr ${Math.round(gefahr * 100)} %. Ohne genug Wasser bleibt Wärme liegen. Trag Wasser aus dem Kondensator in die Kammer.`, von: sauber.id, nach: kammer.id, n: nimm }
  }
  if (s.handgriffe > 0 && uran > 0 && hitze - wasser(kammer) > Math.max(0, platz - 1) && pruefe(s, 'uran', kammer.id, lager.id).max > 0) {
    return { text: 'Die Hitze passt nicht mehr sicher auf die freien Plätze, und sauberes Wasser fehlt. Hol Uran zurück ins Zwischenlager.', von: kammer.id, nach: lager.id, n: 1 }
  }
  const kond = feld(s, 'kondensator-1')
  if (kond && n(kond, 'schwarz') > 0 && s.handgriffe > 0 && pruefe(s, 'schwarz', kond.id, 'fluss-1').max > 0 && wasser(kond) + dampf(kond) + n(kond, 'schwarz') >= s.balance.plaetze.kondensator) {
    return { text: 'Im Kondensator nehmen schwarze Chips den Platz weg. Trag einen in den Fluss, sonst passt kein Abdampf mehr hinein.', von: kond.id, nach: 'fluss-1' }
  }
  {
    const t = kaputtestes(s)
    if (t && s.handgriffe > 0) return { text: `${t.name} hat einen schwarzen Chip. Er nimmt einen Platz weg. Trag ihn in den Fluss, der beschwert sich leise.`, von: t.id, nach: 'fluss-1' }
  }
  if (istEingefuehrt(s)) {
    return { text: 'Mehr weiß ich auch nicht. Ab jetzt steht hier, was gleich passiert. Tippe darauf, dann siehst du die Wege auf dem Plan.', knopf: 'runde' }
  }
  if (s.handgriffe > 0 && uran === 0 && wasser(kammer) > 0 && s.kritikalitaet + 3 - n(kammer, 'absorption') <= heil(s, kammer) && n(lager, 'uran') > 0 && pruefe(s, 'uran', lager.id, kammer.id).max > 0) {
    return { text: 'Die Kammer hat kein Uran. Trag 1 aus dem Zwischenlager hinein und denk an das Wasser.', von: lager.id, nach: kammer.id, n: 1 }
  }
  if (s.handgriffe > 0 && s.kritikalitaet + augen - n(kammer, 'absorption') > 4 && stab && n(stab, 'absorption') > 0 && pruefe(s, 'absorption', stab.id, kammer.id).max > 0) {
    return { text: 'Der Balken steht hoch. Leg Absorption auf den Reaktor.', von: stab.id, nach: kammer.id, n: 1 }
  }
  return { text: 'Trag Wasser von der Turbine in die Kammer und Dampf auf die Turbine. Was die Runde nicht schafft, bleibt liegen.', knopf: 'runde' }
}
