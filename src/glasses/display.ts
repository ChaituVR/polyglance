import {
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ListContainerProperty,
  ListItemContainerProperty,
  MenuContainerProperty,
  MenuItemProperty,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk'

export const SCREEN = { width: 576, height: 288 } as const

interface Box {
  name: string
  x: number
  y: number
  w: number
  h: number
}

export interface TextBox extends Box {
  content: string
  brightness?: number
  border?: number
  padding?: number
}

export interface ListBox extends Box {
  items: string[]
}

export interface MenuItem {
  id: number
  label: string
}

export interface Page {
  layout: string
  texts: TextBox[]
  images?: Box[]
  list?: ListBox
  menu?: MenuItem[]
}

const CAPTURE = 'capture'

export class Display {
  private queue: Promise<unknown> = Promise.resolve()
  private current: Page | null = null
  private ids = new Map<string, number>()
  private pendingImages = new Map<string, Uint8Array>()
  private isSendingImages = false

  constructor(private readonly bridge: EvenAppBridge) {}

  async show(page: Page): Promise<boolean> {
    let isRebuilt = false
    await this.enqueue(async () => {
      const previous = this.current
      if (previous && previous.layout === page.layout && sameMenu(previous.menu, page.menu) && !page.list) {
        await this.patch(previous, page)
      } else {
        await this.build(page)
        isRebuilt = true
      }
      this.current = page
    })
    return isRebuilt
  }

  setImage(name: string, png: Uint8Array): void {
    this.pendingImages.set(name, png)
    void this.flushImages()
  }

  exit(): Promise<void> {
    return this.enqueue(async () => {
      await this.bridge.shutDownPageContainer(1)
    })
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.queue.then(task, task)
    this.queue = next.catch(err => console.error('[display]', err))
    return next
  }

  private async patch(previous: Page, next: Page): Promise<void> {
    for (const text of next.texts) {
      const before = previous.texts.find(item => item.name === text.name)
      if (before && before.content === text.content && before.brightness === text.brightness) continue
      await this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: this.ids.get(text.name),
          containerName: text.name,
          content: text.content,
          ...(text.brightness === undefined ? {} : { textColor: text.brightness }),
        }),
      )
    }
  }

  private async build(page: Page): Promise<void> {
    this.ids.clear()
    let nextId = 1
    const assign = (name: string) => {
      const id = nextId++
      this.ids.set(name, id)
      return id
    }

    const textObject: TextContainerProperty[] = []
    if (!page.list) {
      textObject.push(
        new TextContainerProperty({
          xPosition: 0,
          yPosition: 0,
          width: SCREEN.width,
          height: SCREEN.height,
          containerID: assign(CAPTURE),
          containerName: CAPTURE,
          content: ' ',
          isEventCapture: 1,
        }),
      )
    }
    for (const text of page.texts) {
      textObject.push(
        new TextContainerProperty({
          xPosition: text.x,
          yPosition: text.y,
          width: text.w,
          height: text.h,
          borderWidth: text.border ?? 0,
          borderColor: 8,
          borderRadius: text.border ? 6 : 0,
          paddingLength: text.padding ?? 0,
          containerID: assign(text.name),
          containerName: text.name,
          content: text.content,
          textColor: text.brightness ?? 4,
          isEventCapture: 0,
        }),
      )
    }

    const listObject = page.list
      ? [
          new ListContainerProperty({
            xPosition: page.list.x,
            yPosition: page.list.y,
            width: page.list.w,
            height: page.list.h,
            borderWidth: 0,
            paddingLength: 4,
            containerID: assign(page.list.name),
            containerName: page.list.name,
            isEventCapture: 1,
            itemContainer: new ListItemContainerProperty({
              itemCount: page.list.items.length,
              itemWidth: page.list.w - 8,
              isItemSelectBorderEn: 1,
              itemName: page.list.items,
            }),
          }),
        ]
      : []

    const imageObject = (page.images ?? []).map(
      image =>
        new ImageContainerProperty({
          xPosition: image.x,
          yPosition: image.y,
          width: image.w,
          height: image.h,
          containerID: assign(image.name),
          containerName: image.name,
        }),
    )

    const menuObject = page.menu?.length
      ? new MenuContainerProperty({
          menuItems: page.menu.map(item => new MenuItemProperty({ itemID: item.id, itemName: item.label })),
        })
      : undefined

    const payload = {
      containerTotalNum: textObject.length + listObject.length + imageObject.length,
      textObject,
      ...(listObject.length ? { listObject } : {}),
      ...(imageObject.length ? { imageObject } : {}),
      ...(menuObject ? { menuObject } : {}),
    }

    if (this.current === null) {
      const result = await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(payload))
      if (result === 0) return
    }
    const isRebuilt = await this.bridge.rebuildPageContainer(new RebuildPageContainer(payload))
    if (!isRebuilt) throw new Error('The glasses rejected the page layout')
  }

  private async flushImages(): Promise<void> {
    if (this.isSendingImages) return
    this.isSendingImages = true
    try {
      while (this.pendingImages.size > 0) {
        const [name, png] = this.pendingImages.entries().next().value as [string, Uint8Array]
        this.pendingImages.delete(name)
        await this.enqueue(async () => {
          const containerID = this.ids.get(name)
          if (containerID === undefined) return
          const result = await this.bridge.updateImageRawData(
            new ImageRawDataUpdate({ containerID, containerName: name, imageData: png }),
          )
          if (String(result) !== 'success') console.warn('[display] image update', name, result)
        })
      }
    } finally {
      this.isSendingImages = false
    }
  }
}

function sameMenu(a: MenuItem[] | undefined, b: MenuItem[] | undefined): boolean {
  const left = a ?? []
  const right = b ?? []
  return left.length === right.length && left.every((item, i) => item.id === right[i].id && item.label === right[i].label)
}
