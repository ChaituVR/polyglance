import { OsEventTypeList, type EvenAppBridge, type EvenHubEvent } from '@evenrealities/even_hub_sdk'

export type Input =
  | { type: 'tap' }
  | { type: 'doubleTap' }
  | { type: 'up' }
  | { type: 'down' }
  | { type: 'holdStart' }
  | { type: 'holdEnd' }
  | { type: 'select'; index: number }
  | { type: 'menu'; id: number }
  | { type: 'audio'; pcm: Uint8Array }
  | { type: 'exit' }

function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

export function toInputs(event: EvenHubEvent): Input[] {
  if (event.audioEvent?.audioPcm) return [{ type: 'audio', pcm: event.audioEvent.audioPcm }]

  const menuId = event.menuItemClickEvent?.itemID
  if (menuId !== undefined) return [{ type: 'menu', id: menuId }]

  const listType = eventTypeOf(event.listEvent)
  if (listType === OsEventTypeList.DOUBLE_CLICK_EVENT) return [{ type: 'doubleTap' }]
  if (listType === OsEventTypeList.CLICK_EVENT) {
    return [{ type: 'select', index: event.listEvent?.currentSelectItemIndex ?? 0 }]
  }

  const type = eventTypeOf(event.sysEvent) ?? eventTypeOf(event.textEvent)
  switch (type) {
    case OsEventTypeList.DOUBLE_CLICK_EVENT:
      return [{ type: 'doubleTap' }]
    case OsEventTypeList.CLICK_EVENT:
      return [{ type: 'tap' }]
    case OsEventTypeList.SCROLL_TOP_EVENT:
      return [{ type: 'up' }]
    case OsEventTypeList.SCROLL_BOTTOM_EVENT:
      return [{ type: 'down' }]
    case OsEventTypeList.LONG_PRESS_EVENT:
      return [{ type: 'holdStart' }]
    case OsEventTypeList.LONG_PRESS_RELEASE_EVENT:
      return [{ type: 'holdEnd' }]
    case OsEventTypeList.SYSTEM_EXIT_EVENT:
    case OsEventTypeList.ABNORMAL_EXIT_EVENT:
      return [{ type: 'exit' }]
    default:
      return []
  }
}

export function listenForInput(bridge: EvenAppBridge, handle: (input: Input) => void): () => void {
  return bridge.onEvenHubEvent(event => {
    for (const input of toInputs(event)) handle(input)
  })
}
