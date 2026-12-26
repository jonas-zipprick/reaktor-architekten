import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const API = 'https://api.github.com/repos/jonas-zipprick/reaktor-architekten'

async function hole<T>(pfad: string): Promise<T> {
  const r = await fetch(`${API}/${pfad}`, { signal: AbortSignal.timeout(5000), headers: { 'user-agent': 'reaktor-architekten' } })
  if (!r.ok) throw new Error(`GitHub antwortet mit ${r.status}`)
  return (await r.json()) as T
}

function gleicherInhalt(datei: { path: string; sha: string }): boolean {
  try {
    const inhalt = readFileSync(datei.path)
    return createHash('sha1').update(`blob ${inhalt.length}\0`).update(inhalt).digest('hex') === datei.sha
  } catch {
    return false
  }
}

/**
 * Der Commit, aus dem gerade gebaut wird, oder ''. Beim Veröffentlichen fehlt das Git-Verzeichnis.
 * Dann zählt der neueste Commit auf GitHub, dessen Dateien genau den hier liegenden entsprechen.
 */
export async function ermittleCommit(): Promise<string> {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    // Kein Git, weiter mit GitHub.
  }
  try {
    for (const { sha } of await hole<{ sha: string }[]>('commits?path=web&per_page=5')) {
      const { tree } = await hole<{ tree: { path: string; type: string; sha: string }[] }>(`git/trees/${sha}:web?recursive=1`)
      const dateien = tree.filter((d) => d.type === 'blob' && /^(src|public)\/|^index\.html$/.test(d.path))
      if (dateien.length > 0 && dateien.every(gleicherInhalt)) return sha.slice(0, 7)
    }
  } catch (fehler) {
    console.warn('Commit nicht ermittelt, die Versionsangabe zeigt nur die Build-Zeit.', fehler)
  }
  return ''
}
