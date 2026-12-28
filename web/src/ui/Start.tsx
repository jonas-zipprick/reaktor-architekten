import { useState } from 'react'
import type { Szenario } from '../game/partie.ts'
import { ladeRekorde } from '../game/storage.ts'
import type { GameState } from '../game/types.ts'
import { OHNE_SPEICHERN } from './eingabe.ts'
import { Rubel } from './Leisten.tsx'

export function zufallsSeed(): string {
  const silben = ['ka', 'ro', 'mi', 'tu', 'ne', 'wo', 'li', 'sa', 'pe', 'du', 'gor', 'nik', 'min', 'sk']
  const w = () => silben[Math.floor(Math.random() * silben.length)]
  return `${w()}${w()}${w()}-${10 + Math.floor(Math.random() * 90)}`
}

function Plakat() {
  return (
    <svg viewBox="0 0 400 300" className="plakat" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="300" fill="#e7b04a" />
      <g fill="#d98a35">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M200 190L-160-60-60-160Z" transform={`rotate(${i * 30} 200 190)`} opacity={i % 2 ? 0.75 : 0} />
        ))}
      </g>
      <circle cx="200" cy="190" r="86" fill="#c5402d" />
      <g fill="#f6ecd6">
        <path d="M86 92q-22-14 4-26 6-20 34-10 18-16 38 2 24-2 18 20-2 12-20 12z" opacity=".95" />
        <path d="M236 74q-18-10 2-20 8-14 28-6 16-10 30 4 18 2 10 16-4 8-14 6z" opacity=".95" />
      </g>
      <g stroke="#2b2420" strokeWidth="4" strokeLinejoin="round">
        <path d="M94 92h60q-14 50 14 118H72q34-64 22-118z" fill="#dcd6c3" />
        <path d="M96 108h56" stroke="#c5402d" strokeWidth="11" />
        <path d="M240 78h50q-10 54 12 132h-82q28-70 20-132z" fill="#dcd6c3" />
        <path d="M242 94h46" stroke="#c5402d" strokeWidth="11" />
        <path d="M136 212v-52h40v-24h60v24h36v52z" fill="#2f7f88" />
        <path d="M200 136V96h12v40" fill="#f6ecd6" />
        <path d="M200 106h12M200 120h12" stroke="#c5402d" strokeWidth="6" />
      </g>
      <g fill="#f3d27a" stroke="#2b2420" strokeWidth="2">
        <path d="M146 172h14v12h-14zM168 172h14v12h-14zM190 172h14v12h-14zM212 172h14v12h-14zM234 172h14v12h-14zM146 192h14v12h-14zM168 192h14v12h-14zM212 192h14v12h-14zM234 192h14v12h-14z" />
        <path d="M190 192h14v12h-14z" fill="#9ad44a" />
      </g>
      <path d="M0 212h400v88H0z" fill="#2b2420" />
      <g fill="none" stroke="#2b2420" strokeWidth="3">
        <path d="M344 212l9-86h8l9 86M336 146h42M340 164h34M348 186l20-22M366 186l-20-22" />
        <path d="M400 150q-26 4-26-4M400 168q-28 4-28-4" strokeWidth="2" />
      </g>
      <g transform="translate(92 206)">
        <path d="M0 98V36q0-16 22-16t22 16v62z" fill="#c5402d" />
        <circle cx="22" cy="4" r="14" fill="#f0c9a0" />
        <path d="M6 0q0-17 16-17T38 0l4 3H2z" fill="#2f7f88" />
        <path d="M40 40L86 6l6 8-44 44z" fill="#c5402d" />
        <circle cx="91" cy="8" r="7" fill="#f0c9a0" />
        <path d="M14 6q8 7 16 0" stroke="#2b2420" strokeWidth="2.500" fill="none" />
        <circle cx="16" cy="0" r="1.800" fill="#2b2420" />
        <circle cx="28" cy="0" r="1.800" fill="#2b2420" />
      </g>
    </svg>
  )
}

export function StartBild({ offen, namen, erstes, onWeiter, onNeu, onRegeln, onBuero }: {
  offen: GameState | null
  namen: string[]
  /** Noch nie die Einführung zu Ende gespielt. */
  erstes: boolean
  onWeiter: () => void
  onNeu: (szenario: Szenario, spieler: string[], seed: string) => void
  onRegeln: () => void
  onBuero: () => void
}) {
  const [spieler, setSpieler] = useState<string[]>(namen.length > 0 ? namen : [''])
  const [szenario, setSzenario] = useState<Szenario>(erstes ? 'lehre' : 'zufall')
  const best = ladeRekorde().find((r) => r.szenario === szenario)
  const laeuft = offen && offen.phase !== 'ende'
  const los = () => {
    const sauber = spieler.map((n, i) => n.trim() || (spieler.length === 1 ? 'Jonas' : `Schichtleiter ${i + 1}`))
    onNeu(szenario, sauber, zufallsSeed())
  }
  return (
    <main className="start">
      <Plakat />
      <div className="start-karte">
        <h1>
          Reaktor-Architekten
          <span>Bei mir lief er noch!</span>
        </h1>
        <p className="lead">Fahrt gemeinsam ein Kraftwerk hoch, verdient Rubel und übergebt, bevor es jemand merkt.</p>
        {laeuft && (
          <button className="knopf haupt gross" onClick={onWeiter} autoFocus>
            Weiterspielen, Runde {offen.runde}
          </button>
        )}
        <fieldset className="wahl">
          <legend>Anlage</legend>
          <label className={szenario === 'lehre' ? 'an' : ''}>
            <input type="radio" name="szenario" checked={szenario === 'lehre'} onChange={() => setSzenario('lehre')} />
            <b>Lehranlage</b>
            <span>Sechs Brettteile mit Lehrseite, Wassili erklärt die ersten Runden</span>
          </label>
          <label className={szenario === 'zweite' ? 'an' : ''}>
            <input type="radio" name="szenario" checked={szenario === 'zweite'} onChange={() => setSzenario('zweite')} />
            <b>Zweite Anlage</b>
            <span>Neun Brettteile, immer gleich, mit Wärmetauscher. Du legst das Lager selbst an</span>
          </label>
          <label className={szenario === 'zufall' ? 'an' : ''}>
            <input type="radio" name="szenario" checked={szenario === 'zufall'} onChange={() => setSzenario('zufall')} />
            <b>Fünfjahresplan</b>
            <span>Zwölf Brettteile, verdeckt gemischt, jede Anlage anders</span>
          </label>
        </fieldset>
        <fieldset className="namen">
          <legend>Wer spielt mit?</legend>
          {spieler.map((n, i) => (
            <span key={i} className="namensfeld">
              <input
                {...OHNE_SPEICHERN}
                type="text"
                inputMode="text"
                value={n}
                maxLength={14}
                placeholder={spieler.length === 1 ? 'Dein Name' : `Schichtleiter ${i + 1}`}
                aria-label={`Spieler ${i + 1}`}
                onChange={(e) => setSpieler(spieler.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') los()
                }}
              />
              {spieler.length > 1 && (
                <button onClick={() => setSpieler(spieler.filter((_, j) => j !== i))} aria-label={`${n || `Schichtleiter ${i + 1}`} entfernen`}>
                  ×
                </button>
              )}
            </span>
          ))}
          {spieler.length < 4 && (
            <button className="textknopf" onClick={() => setSpieler([...spieler, ''])}>
              + Mitspieler am selben Gerät
            </button>
          )}
        </fieldset>
        <button className={`knopf gross ${laeuft ? '' : 'haupt'}`} onClick={los}>
          {laeuft ? 'Neue Partie' : 'Schicht antreten'}
        </button>
        <div className="start-fuss">
          <button className="textknopf" onClick={onRegeln}>
            Regelheft
          </button>
          <button className="textknopf" onClick={onBuero}>
            Konstruktionsbüro
          </button>
          {best && spieler.length === 1 && (
            <span className="best">
              Bestleistung <Rubel wert={best.rubel} />
            </span>
          )}
        </div>
      </div>
    </main>
  )
}
