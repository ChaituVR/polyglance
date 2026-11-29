import { describe, expect, it } from 'vitest'
import { toInputs } from './input'

describe('toInputs', () => {
  it('treats a system event without a type as a tap', () => {
    expect(toInputs({ sysEvent: { eventSource: 1 } } as never)).toEqual([{ type: 'tap' }])
  })

  it('maps swipes on the capture container', () => {
    expect(toInputs({ textEvent: { containerID: 1, eventType: 1 } } as never)).toEqual([{ type: 'up' }])
    expect(toInputs({ textEvent: { containerID: 1, eventType: 2 } } as never)).toEqual([{ type: 'down' }])
  })

  it('maps double tap and long press', () => {
    expect(toInputs({ sysEvent: { eventType: 3 } } as never)).toEqual([{ type: 'doubleTap' }])
    expect(toInputs({ sysEvent: { eventType: 9 } } as never)).toEqual([{ type: 'holdStart' }])
    expect(toInputs({ sysEvent: { eventType: 10 } } as never)).toEqual([{ type: 'holdEnd' }])
  })

  it('reads the selected list row, defaulting to the first', () => {
    expect(toInputs({ listEvent: { containerID: 3 } } as never)).toEqual([{ type: 'select', index: 0 }])
    expect(toInputs({ listEvent: { containerID: 3, currentSelectItemIndex: 2 } } as never)).toEqual([
      { type: 'select', index: 2 },
    ])
  })

  it('maps menu picks and ignores empty events', () => {
    expect(toInputs({ menuItemClickEvent: { itemID: 3 } } as never)).toEqual([{ type: 'menu', id: 3 }])
    expect(toInputs({})).toEqual([])
  })
})
