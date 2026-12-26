let ctx: AudioContext | null = null
let an = true

export function stelleTon(aktiv: boolean): void {
  an = aktiv
}

function kontext(): AudioContext | null {
  if (!an || typeof AudioContext === 'undefined') return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function klang(hz: number, dauer: number, laut: number, form: OscillatorType, start = 0, ziel?: number): void {
  const c = kontext()
  if (!c) return
  const t = c.currentTime + start
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = form
  o.frequency.setValueAtTime(hz, t)
  if (ziel) o.frequency.exponentialRampToValueAtTime(ziel, t + dauer)
  g.gain.setValueAtTime(laut, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dauer)
}

export const TON = {
  nehmen: () => klang(520, 0.05, 0.05, 'triangle'),
  legen: () => {
    klang(240, 0.07, 0.12, 'triangle', 0, 120)
    klang(1400, 0.02, 0.03, 'square')
  },
  nein: () => klang(130, 0.14, 0.06, 'square', 0, 90),
  hebel: () => {
    klang(90, 0.16, 0.16, 'sawtooth', 0, 50)
    klang(300, 0.05, 0.08, 'square', 0.08)
  },
  geld: () => {
    klang(990, 0.09, 0.05, 'triangle')
    klang(1320, 0.14, 0.05, 'triangle', 0.07)
  },
  rost: () => klang(170, 0.12, 0.08, 'sawtooth', 0, 70),
  alarm: () => {
    for (let i = 0; i < 3; i++) klang(440, 0.22, 0.07, 'square', i * 0.3, 620)
  },
  schmelze: () => {
    klang(70, 1.8, 0.3, 'sawtooth', 0, 28)
    klang(200, 1.2, 0.1, 'square', 0.1, 40)
  },
}
