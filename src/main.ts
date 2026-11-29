import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { App } from './app'
import { mountCompanion } from './companion/ui'
import { enableDevCommands } from './dev'
import { listenForInput } from './glasses/input'
import { LocalVoice } from './voice/voice'

const bridge = await waitForEvenAppBridge()
const voice = new LocalVoice(bridge)
const app = new App(bridge, voice)

listenForInput(bridge, input => app.handle(input))
mountCompanion(document.querySelector<HTMLElement>('#app')!, app, voice)
enableDevCommands(app)

await app.start()
voice.warm()
console.log('[polyglance] ready')
