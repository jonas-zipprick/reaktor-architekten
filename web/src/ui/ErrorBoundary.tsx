import { Component, type ErrorInfo, type ReactNode } from 'react'
import { sicherePartie } from '../game/storage.ts'

export class ErrorBoundary extends Component<{ children: ReactNode }, { fehler: Error | null }> {
  state = { fehler: null as Error | null }

  static getDerivedStateFromError(fehler: Error) {
    return { fehler }
  }

  componentDidCatch(fehler: Error, info: ErrorInfo) {
    console.error(fehler, info.componentStack)
  }

  render() {
    if (!this.state.fehler) return this.props.children
    return (
      <div className="panne">
        <h1>Störung im Betriebsablauf</h1>
        <p>Das war nicht vorgesehen. Die Partie lässt sich vielleicht noch retten.</p>
        <pre>{this.state.fehler.message}</pre>
        <div className="reihe">
          <button className="knopf" onClick={() => location.reload()}>
            Neu laden
          </button>
          <button
            className="knopf leise"
            onClick={() => {
              sicherePartie(null)
              location.reload()
            }}
          >
            Partie verwerfen und neu laden
          </button>
        </div>
      </div>
    )
  }
}
