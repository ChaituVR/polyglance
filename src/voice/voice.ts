import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

export type VoiceStatus = 'idle' | 'loading' | 'ready' | 'unavailable'

export interface Voice {
  readonly status: VoiceStatus
  warm(): void
  start(): Promise<void>
  push(pcm: Uint8Array): void
  stop(): Promise<string>
  transcribe(pcm: Uint8Array): Promise<string>
}

type Transcriber = (samples: Float32Array) => Promise<{ text: string } | { text: string }[]>

const MODEL = 'onnx-community/moonshine-tiny-ONNX'
const SAMPLE_RATE = 16000
const MAX_BYTES = SAMPLE_RATE * 2 * 12
const MIN_SAMPLES = SAMPLE_RATE * 0.25
const LEAD_SAMPLES = SAMPLE_RATE * 0.25
const PADDED_SAMPLES = SAMPLE_RATE * 2.5

export function toSamples(pcm: Uint8Array): Float32Array {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength - (pcm.byteLength % 2))
  const count = view.byteLength / 2
  const samples = new Float32Array(Math.max(count + LEAD_SAMPLES * 2, PADDED_SAMPLES))
  for (let i = 0; i < count; i++) samples[LEAD_SAMPLES + i] = view.getInt16(i * 2, true) / 32768
  return samples
}

export class LocalVoice implements Voice {
  status: VoiceStatus = 'idle'
  onStatus: () => void = () => {}

  private chunks: Uint8Array[] = []
  private bytes = 0
  private transcriber: Promise<Transcriber> | null = null

  constructor(private readonly bridge: EvenAppBridge) {}

  warm(): void {
    void this.load().catch(err => console.warn('[voice] model not loaded', err))
  }

  async start(): Promise<void> {
    this.chunks = []
    this.bytes = 0
    this.warm()
    await this.bridge.audioControl(true)
  }

  push(pcm: Uint8Array): void {
    if (this.bytes >= MAX_BYTES) return
    this.chunks.push(pcm)
    this.bytes += pcm.byteLength
  }

  async stop(): Promise<string> {
    await this.bridge.audioControl(false)
    const pcm = new Uint8Array(this.bytes)
    let offset = 0
    for (const chunk of this.chunks) {
      pcm.set(chunk, offset)
      offset += chunk.byteLength
    }
    this.chunks = []
    this.bytes = 0
    return this.transcribe(pcm)
  }

  async transcribe(pcm: Uint8Array): Promise<string> {
    if (pcm.byteLength / 2 < MIN_SAMPLES) return ''
    const transcriber = await this.load()
    const result = await transcriber(toSamples(pcm))
    const text = Array.isArray(result) ? (result[0]?.text ?? '') : result.text
    return text.trim()
  }

  private load(): Promise<Transcriber> {
    if (this.transcriber) return this.transcriber
    this.setStatus('loading')
    this.transcriber = (async () => {
      const { env, pipeline } = await import('@huggingface/transformers')
      env.allowRemoteModels = false
      env.allowLocalModels = true
      env.localModelPath = new URL('models/', document.baseURI).pathname
      const wasm = env.backends.onnx.wasm
      if (wasm) {
        wasm.wasmPaths = {
          mjs: new URL('ort/ort-wasm-simd-threaded.mjs', document.baseURI).href,
          wasm: new URL('ort/ort-wasm-simd-threaded.wasm', document.baseURI).href,
        }
        wasm.numThreads = 1
      }
      const transcriber = await pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm' })
      this.setStatus('ready')
      return transcriber as unknown as Transcriber
    })()
    this.transcriber.catch(() => {
      this.transcriber = null
      this.setStatus('unavailable')
    })
    return this.transcriber
  }

  private setStatus(status: VoiceStatus): void {
    this.status = status
    this.onStatus()
  }
}
