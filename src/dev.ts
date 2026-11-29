import type { App } from './app'

export function enableDevCommands(app: App): void {
  if (!import.meta.hot) return
  import.meta.hot.on('polyglance:say', (data: { text: string }) => void app.command(data.text))
  import.meta.hot.on('polyglance:reset', () => void app.resetAccount())
  import.meta.hot.on('polyglance:hear', (data: { pcm: string }) => {
    const bytes = Uint8Array.from(atob(data.pcm), char => char.charCodeAt(0))
    void app.hear(bytes)
  })
}
