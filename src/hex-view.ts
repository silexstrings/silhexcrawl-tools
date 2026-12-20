import { ItemView, Keymap, type TFile } from 'obsidian'
import { renderNote } from './render-map'
import { watchMap, type Hex } from './vault-map'

export const VIEW_TYPE = 'hexcrawl-navigator'

export class HexView extends ItemView {
  path: string | undefined

  override getViewType() {
    return VIEW_TYPE
  }

  override getDisplayText() {
    return 'Hex flower'
  }

  override getIcon() {
    return 'hexagon'
  }

  override async onOpen() {
    // Not `active-leaf-change`: it misses a new file opened in the same leaf.
    this.registerEvent(this.app.workspace.on('file-open', (file) => this.show(file)))
    watchMap(this, this.app, () => this.render())
    this.show(this.app.workspace.getActiveFile())
  }

  private show(file: TFile | null) {
    this.path = file?.path
    this.render()
  }

  private render() {
    const el = this.contentEl
    el.empty()
    if (this.path === undefined) {
      el.createDiv({ cls: 'hexcrawl-empty', text: 'Not a hex note' })
      return
    }
    const hex = renderNote(el, this.app, this.path)
    if (hex) this.renderInfo(el, hex)
  }

  private renderInfo(el: HTMLElement, hex: Hex) {
    const info = el.createDiv({ cls: 'hexcrawl-info' })
    info.createEl('h4', { text: [hex.id, hex.terrain?.name].filter(Boolean).join(' · ') })
    if (hex.region) this.link(info.createDiv({ text: 'Region: ' }), hex.region.basename, hex.region.path, hex.file.path)
    if (hex.pois.length === 0) return
    const list = info.createEl('ul')
    for (const poi of hex.pois) {
      const item = list.createEl('li')
      this.link(item, poi.name, `${hex.file.path}#${poi.name}`, hex.file.path)
      item.createSpan({ cls: 'hexcrawl-muted', text: ` ${poi.type}${poi.obvious ? ', obvious' : ''}` })
    }
  }

  private link(parent: HTMLElement, text: string, linktext: string, sourcePath: string) {
    parent.createEl('a', { cls: 'internal-link', text, href: linktext }).addEventListener('click', (evt) => {
      evt.preventDefault()
      void this.app.workspace.openLinkText(linktext, sourcePath, Keymap.isModEvent(evt))
    })
  }
}
