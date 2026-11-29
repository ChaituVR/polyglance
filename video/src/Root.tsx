import { Composition } from 'remotion'
import { DURATION, Demo, FPS } from './Demo'

export const RemotionRoot = () => (
  <Composition id="Demo" component={Demo} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
)
