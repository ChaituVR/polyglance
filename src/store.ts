import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

const PREFIX = 'polyglance.'

export class Store {
  constructor(private readonly bridge: EvenAppBridge) {}

  async read<T>(key: string, fallback: T): Promise<T> {
    const raw = (await this.readBridge(key)) || this.readBrowser(key)
    if (!raw) return fallback
    try {
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  async write(key: string, value: unknown): Promise<void> {
    const raw = JSON.stringify(value)
    try {
      window.localStorage.setItem(PREFIX + key, raw)
    } catch (err) {
      console.warn('[store] browser storage unavailable', err)
    }
    try {
      await this.bridge.setLocalStorage(PREFIX + key, raw)
    } catch (err) {
      console.warn('[store] bridge storage unavailable', err)
    }
  }

  private async readBridge(key: string): Promise<string> {
    try {
      return (await this.bridge.getLocalStorage(PREFIX + key)) ?? ''
    } catch {
      return ''
    }
  }

  private readBrowser(key: string): string {
    try {
      return window.localStorage.getItem(PREFIX + key) ?? ''
    } catch {
      return ''
    }
  }
}
