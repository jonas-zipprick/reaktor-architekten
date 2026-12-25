import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  message: string | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : 'Unbekannter Anzeigefehler'
    return { message }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Reaktor-Architekten Anzeigefehler', error, info.componentStack)
  }

  render() {
    if (!this.state.message) return this.props.children
    return (
      <div className="app menu crash">
        <div className="hazard" />
        <h1>Anzeige unterbrochen</h1>
        <p>Die Oberfläche ist abgestürzt. Die Partie bleibt gespeichert, solange der Spielstand lesbar ist.</p>
        <p className="muted">{this.state.message}</p>
        <button className="primary" onClick={() => window.location.reload()}>
          Neu laden
        </button>
        <button
          onClick={() => {
            try {
              localStorage.removeItem('reaktor-architekten-partie')
            } catch {
              /* Der nächste Start zeigt dann das Menü, falls der Speicher wieder geht. */
            }
            window.location.reload()
          }}
        >
          Spielstand verwerfen und neu laden
        </button>
      </div>
    )
  }
}
