import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'

export const FPS = 30

const GREEN = '#3dff7a'
const INK = '#e8f5ea'
const DIM = '#7d9a84'
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", system-ui, sans-serif'
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

type Move = 'swipe' | 'fade' | 'cut'

type Scene =
  | { kind: 'title'; frames: number }
  | { kind: 'glass'; shot: string; move: Move; gesture?: string; caption: string; frames: number }
  | { kind: 'voice'; shot: string; move: Move; quote: string; clip: string; seconds: number; frames: number }
  | { kind: 'phone'; caption: string; frames: number }
  | { kind: 'outro'; frames: number }

const SCENES: Scene[] = [
  { kind: 'title', frames: 100 },
  { kind: 'glass', shot: '02_next', move: 'fade', caption: 'Live Polymarket odds at a glance', frames: 135 },
  { kind: 'glass', shot: '03_next', move: 'swipe', gesture: 'Swipe', caption: 'The next market', frames: 90 },
  { kind: 'glass', shot: '04_ticket', move: 'fade', gesture: 'Tap', caption: 'The ticket quotes a real fill from the live order book', frames: 150 },
  { kind: 'glass', shot: '05_bought', move: 'fade', gesture: 'Tap', caption: 'Bought. A paper trade, filled against real asks', frames: 120 },
  { kind: 'glass', shot: '06_held', move: 'fade', caption: 'The position and its profit follow live prices', frames: 110 },
  { kind: 'voice', shot: '07_say', move: 'swipe', quote: 'bet twenty five on yes', clip: 'v4', seconds: 1.9, frames: 130 },
  { kind: 'glass', shot: '08_gotit', move: 'fade', caption: 'Speech is recognised on the phone. No server, no API key', frames: 90 },
  { kind: 'glass', shot: '09_voice_ticket', move: 'fade', caption: 'The spoken order is first in the ticket', frames: 130 },
  { kind: 'glass', shot: '10_voice_bought', move: 'fade', gesture: 'Tap', caption: 'One tap confirms it', frames: 100 },
  { kind: 'voice', shot: '11_say_find', move: 'fade', quote: 'find bitcoin', clip: 'v2', seconds: 1.3, frames: 95 },
  { kind: 'glass', shot: '12_search', move: 'fade', caption: 'Any topic becomes a deck of live markets', frames: 120 },
  { kind: 'voice', shot: '12_search', move: 'cut', quote: 'positions', clip: 'v3', seconds: 0.9, frames: 85 },
  { kind: 'glass', shot: '14_account', move: 'fade', caption: 'The paper account, marked to live prices', frames: 120 },
  { kind: 'glass', shot: '15_position', move: 'swipe', gesture: 'Swipe', caption: 'Open positions', frames: 90 },
  { kind: 'glass', shot: '16_sell_ticket', move: 'fade', gesture: 'Tap', caption: 'Selling is priced from the live bids', frames: 130 },
  { kind: 'glass', shot: '17_sold', move: 'fade', gesture: 'Tap', caption: 'Sold. The cash is back in the paper account', frames: 115 },
  { kind: 'phone', caption: 'On the phone: account, watchlist, default stake, read-only wallet', frames: 130 },
  { kind: 'outro', frames: 120 },
]

export const DURATION = SCENES.reduce((total, scene) => total + scene.frames, 0)

const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((total, scene) => total + scene.frames, 0))
const VOICE_AT = 18

const VOICES = SCENES.flatMap((scene, i) =>
  scene.kind === 'voice' ? [{ from: STARTS[i] + VOICE_AT, to: STARTS[i] + VOICE_AT + Math.ceil(scene.seconds * FPS) }] : [],
)

const SOUNDS = SCENES.flatMap((scene, i) => {
  const at = STARTS[i]
  if (scene.kind === 'title') return [{ file: 'chime', at: at + 6, gain: 0.3 }]
  if (scene.kind === 'outro') return [{ file: 'chime', at: at + 4, gain: 0.25 }]
  if (scene.kind === 'glass' && scene.gesture === 'Tap') return [{ file: 'click', at, gain: 0.5 }]
  if ((scene.kind === 'glass' || scene.kind === 'voice') && scene.move === 'swipe') return [{ file: 'whoosh', at, gain: 0.4 }]
  return []
})

function musicVolume(frame: number) {
  const fades = interpolate(frame, [0, 30, DURATION - 60, DURATION - 5], [0, 1, 1, 0], CLAMP)
  const duck = VOICES.reduce(
    (most, voice) => Math.max(most, interpolate(frame, [voice.from - 10, voice.from, voice.to, voice.to + 10], [0, 1, 1, 0], CLAMP)),
    0,
  )
  return fades * interpolate(duck, [0, 1], [0.4, 0.08])
}

const shotOf = (scene: Scene | undefined) => (scene && (scene.kind === 'glass' || scene.kind === 'voice') ? scene.shot : null)

function FadeIn({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame()
  return <AbsoluteFill style={{ opacity: interpolate(frame, [0, 10], [0, 1], CLAMP) }}>{children}</AbsoluteFill>
}

function Lens({ shot, previous, move }: { shot: string; previous: string | null; move: Move }) {
  const frame = useCurrentFrame()
  const slide = move === 'swipe' && previous ? interpolate(frame, [0, 14], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) }) : 1
  const fade = move === 'fade' && previous ? interpolate(frame, [0, 7], [0, 1], CLAMP) : 1
  const image: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'brightness(1.6)' }
  return (
    <div
      style={{
        position: 'absolute',
        left: 240,
        top: 70,
        width: 1440,
        height: 720,
        borderRadius: 32,
        overflow: 'hidden',
        background: '#000',
        boxShadow: '0 0 0 2px #17482a, 0 0 160px rgba(61, 255, 122, 0.12)',
      }}
    >
      {previous && (slide < 1 || fade < 1) ? (
        <Img src={staticFile(`frames/${previous}.png`)} style={{ ...image, transform: `translateY(${-slide * 100}%)`, opacity: move === 'fade' ? 1 - fade : 1 }} />
      ) : null}
      <Img src={staticFile(`frames/${shot}.png`)} style={{ ...image, transform: `translateY(${(1 - slide) * 100}%)`, opacity: fade }} />
    </div>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span style={{ border: `2px solid ${GREEN}`, color: GREEN, borderRadius: 999, padding: '8px 26px', fontSize: 34, fontWeight: 600 }}>{children}</span>
  )
}

function Row({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame()
  const enter = interpolate(frame, [2, 12], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 850,
        height: 170,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 28,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 18}px)`,
      }}
    >
      {children}
    </div>
  )
}

function Caption({ gesture, text }: { gesture?: string; text: string }) {
  return (
    <Row>
      {gesture ? <Pill>{gesture}</Pill> : null}
      <span style={{ color: INK, fontSize: 48, fontWeight: 500, letterSpacing: -0.5 }}>{text}</span>
    </Row>
  )
}

function Wave({ from, to }: { from: number; to: number }) {
  const frame = useCurrentFrame()
  const level = interpolate(frame, [from - 3, from, to, to + 6], [0.08, 1, 1, 0.08], CLAMP)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, height: 90 }}>
      {Array.from({ length: 18 }, (_, i) => {
        const swing = Math.abs(Math.sin(frame * 0.55 + i * 1.7)) * 0.75 + Math.abs(Math.sin(frame * 0.23 + i * 0.6)) * 0.25
        return <div key={i} style={{ width: 8, height: 10 + 76 * swing * level, borderRadius: 4, background: GREEN }} />
      })}
    </div>
  )
}

function Spoken({ quote, clip, seconds }: { quote: string; clip: string; seconds: number }) {
  const { fps } = useVideoConfig()
  return (
    <>
      <Sequence from={VOICE_AT} layout="none">
        <Audio src={staticFile(`voice/${clip}.wav`)} />
      </Sequence>
      <Row>
        <Pill>Hold and say</Pill>
        <Wave from={VOICE_AT} to={VOICE_AT + Math.ceil(seconds * fps)} />
        <span style={{ color: GREEN, fontSize: 56, fontWeight: 600, letterSpacing: -0.5 }}>“{quote}”</span>
      </Row>
    </>
  )
}

function Title() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const pop = spring({ frame, fps, config: { damping: 200 } })
  const sub = interpolate(frame, [14, 28], [0, 1], CLAMP)
  const out = interpolate(frame, [88, 100], [1, 0], CLAMP)
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: out }}>
      <div style={{ color: GREEN, fontSize: 190, fontWeight: 700, letterSpacing: -6, transform: `scale(${0.92 + 0.08 * pop})`, opacity: pop }}>PolyGlance</div>
      <div style={{ color: INK, fontSize: 60, fontWeight: 500, marginTop: 8, opacity: sub }}>Polymarket on Even G2 glasses</div>
      <div style={{ color: DIM, fontSize: 34, marginTop: 36, opacity: sub }}>Recorded in the Even Hub simulator with live Polymarket data. Paper trading only.</div>
    </AbsoluteFill>
  )
}

function Phone({ caption }: { caption: string }) {
  const frame = useCurrentFrame()
  const rise = interpolate(frame, [0, 16], [40, 0], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  const scroll = interpolate(frame, [24, 112], [0, 374], { ...CLAMP, easing: Easing.inOut(Easing.cubic) })
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 510,
          top: 36,
          width: 900,
          height: 780,
          borderRadius: 44,
          overflow: 'hidden',
          boxShadow: '0 0 0 3px #1f4a2c, 0 0 160px rgba(61, 255, 122, 0.10)',
          transform: `translateY(${rise}px)`,
        }}
      >
        <Img src={staticFile('frames/19_companion.png')} style={{ width: 900, height: 1154, transform: `translateY(${-scroll}px)` }} />
      </div>
      <Caption text={caption} />
    </>
  )
}

function Outro() {
  const frame = useCurrentFrame()
  const line = (at: number) => interpolate(frame, [at, at + 12], [0, 1], CLAMP)
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: GREEN, fontSize: 150, fontWeight: 700, letterSpacing: -5 }}>PolyGlance</div>
      <div style={{ color: INK, fontSize: 52, fontWeight: 500, marginTop: 20, opacity: line(10) }}>Paper trades only. No custody, no keys, no signing.</div>
      <div style={{ color: DIM, fontSize: 40, marginTop: 40, opacity: line(24) }}>github.com/ChaituVR/polyglance</div>
    </AbsoluteFill>
  )
}

function render(scene: Scene, previous: Scene | undefined): ReactNode {
  if (scene.kind === 'title') return <Title />
  if (scene.kind === 'outro') return <FadeIn><Outro /></FadeIn>
  if (scene.kind === 'phone') return <FadeIn><Phone caption={scene.caption} /></FadeIn>
  const lens = <Lens shot={scene.shot} previous={shotOf(previous)} move={scene.move} />
  const below = scene.kind === 'voice' ? <Spoken quote={scene.quote} clip={scene.clip} seconds={scene.seconds} /> : <Caption gesture={scene.gesture} text={scene.caption} />
  const body = (
    <>
      {lens}
      {below}
    </>
  )
  return shotOf(previous) ? body : <FadeIn>{body}</FadeIn>
}

export function Demo() {
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(120% 90% at 50% 30%, #07130b 0%, #030604 70%)', fontFamily: FONT }}>
      <Audio src={staticFile('music/bed.m4a')} volume={musicVolume} />
      {SOUNDS.map((sound, i) => (
        <Sequence key={`sound-${i}`} from={sound.at} durationInFrames={60} layout="none">
          <Audio src={staticFile(`sfx/${sound.file}.wav`)} volume={sound.gain} />
        </Sequence>
      ))}
      {SCENES.map((scene, i) => (
        <Sequence key={i} from={STARTS[i]} durationInFrames={scene.frames} name={shotOf(scene) ?? scene.kind}>
          {render(scene, SCENES[i - 1])}
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
