import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { ermittleCommit } from './commit.ts'

/** Schreibt den Stand in die index.html. Offene Tabs lesen ihn dort nach, siehe src/aktualitaet.ts. */
function stand(): Plugin {
  let content = ''
  return {
    name: 'stand',
    apply: 'build',
    async buildStart() {
      content = `${new Date().toISOString()} ${await ermittleCommit()}`.trim()
    },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'reaktor-stand', content }, injectTo: 'head' }],
  }
}

export default defineConfig({
  plugins: [react(), stand()],
})
