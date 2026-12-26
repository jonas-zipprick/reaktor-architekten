const GEWECHSELT = 'reaktor-gewechselt'
const TISCH = 'reaktor-am-tisch'
const PRUEFABSTAND = 2 * 60_000
/** So lange ohne Eingabe gilt der Tab als verlassen. */
const RUHE = 2 * 60_000
/** Derselbe Stand löst in dieser Zeit höchstens ein Neuladen aus, sonst droht eine Schleife. */
const SPERRE = 10 * 60_000

/** Der Stand aus einer index.html. Die Anmeldeseite und Fehlerseiten haben keinen. */
export const standAus = (html: string): string | null => /<meta name="reaktor-stand" content="([^"]+)"/.exec(html)?.[1] ?? null

export function darfWechseln(x: { jetzt: number; versteckt: boolean; sichtbarSeit: number; letzteEingabe: number }): boolean {
  return x.versteckt || x.letzteEingabe < x.sichtbarSeit || x.jetzt - x.letzteEingabe >= RUHE
}

const eigener = typeof document === 'undefined' ? null : (document.querySelector<HTMLMetaElement>('meta[name="reaktor-stand"]')?.content ?? null)

/** Commit und Build-Zeit für das Menü. */
export function standText(stand = eigener): string {
  if (!stand) return 'Entwicklungsstand'
  const [zeit, commit] = stand.split(' ')
  const gebaut = new Date(zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
  return commit ? `Stand ${commit}, gebaut ${gebaut}` : `Gebaut ${gebaut}`
}

let lage = { amTisch: false, beschaeftigt: false }
/** Die Oberfläche meldet, ob gespielt wird und ob gerade etwas läuft, das ein Neuladen abschneiden würde. */
export const meldeLage = (l: typeof lage): void => {
  lage = l
}

function nimmTischMerker(): boolean {
  try {
    const da = sessionStorage.getItem(TISCH) !== null
    sessionStorage.removeItem(TISCH)
    return da
  } catch {
    return false
  }
}

/** Nach einem selbst ausgelösten Neuladen geht es ohne Startbild am Brett weiter. */
export const zurueckAnDenTisch = nimmTischMerker()

/** Merkt sich das Ziel. Ohne Merkzettel wird nicht neu geladen, weil dann nichts eine Schleife aufhält. */
function merkeWechsel(ziel: string, jetzt: number): boolean {
  try {
    const alt = JSON.parse(sessionStorage.getItem(GEWECHSELT) ?? '{}') as Record<string, number>
    const frisch = Object.fromEntries(Object.entries(alt).filter(([, t]) => jetzt - t < SPERRE))
    if (ziel in frisch) return false
    sessionStorage.setItem(GEWECHSELT, JSON.stringify({ ...frisch, [ziel]: jetzt }))
    if (lage.amTisch) sessionStorage.setItem(TISCH, '1')
    return true
  } catch {
    return false
  }
}

/** Entfernt Service Worker und Caches früherer Versionen. Spielstände liegen im localStorage und bleiben. */
async function raeumeServiceWorkerAb(): Promise<void> {
  for (const r of (await navigator.serviceWorker?.getRegistrations()) ?? []) await r.unregister()
  if ('caches' in window) for (const name of await caches.keys()) await caches.delete(name)
}

export function bleibeAktuell(): void {
  raeumeServiceWorkerAb().catch((fehler) => console.warn('Alter Service Worker nicht entfernt', fehler))
  if (!eigener) return

  let sichtbarSeit = Date.now()
  let letzteEingabe = 0
  let laeuft = false

  const pruefe = async () => {
    if (laeuft) return
    laeuft = true
    try {
      // 'reload' geht am HTTP-Cache vorbei und legt die frische Seite dort für das Neuladen ab.
      const antwort = await fetch('/', { cache: 'reload', signal: AbortSignal.timeout(10_000) })
      const neuer = antwort.ok ? standAus(await antwort.text()) : null
      if (!neuer || neuer === eigener || lage.beschaeftigt) return
      if (document.activeElement?.matches('textarea, input:not([type="radio"], [type="checkbox"])')) return
      const jetzt = Date.now()
      if (darfWechseln({ jetzt, versteckt: document.hidden, sichtbarSeit, letzteEingabe }) && merkeWechsel(neuer, jetzt)) location.reload()
    } catch {
      // Offline oder zur Anmeldung umgeleitet: Das Spiel läuft weiter, die nächste Prüfung kommt.
    } finally {
      laeuft = false
    }
  }

  const zurueck = () => {
    if (!document.hidden) sichtbarSeit = Date.now()
    void pruefe()
  }
  for (const art of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(art, () => (letzteEingabe = Date.now()), { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', zurueck)
  window.addEventListener('pageshow', (e) => e.persisted && zurueck())
  window.addEventListener('online', () => void pruefe())
  setInterval(() => void pruefe(), PRUEFABSTAND)
  void pruefe()
}
