import { Component, ItemView, Keymap, MarkdownRenderer, type HoverPopover, type TFile } from 'obsidian'
import { renderNote } from './render-map'
import { mapFolder, watchMap, type Hex, type HexMap, type Table } from './vault-map'

export const VIEW_TYPE = 'hexcrawl-navigator'

export class HexView extends ItemView {
  path: string | undefined
  private tables = new Component()
  private openTables = new Set<string>()
  hoverPopover: HoverPopover | null = null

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
    // Links in rendered markdown are inert in a custom view.
    this.registerDomEvent(this.contentEl, 'click', (evt) => {
      const link = this.linkAt(evt)
      if (!link) return
      evt.preventDefault()
      void this.app.workspace.openLinkText(link.linktext, link.sourcePath, Keymap.isModEvent(evt))
    })
    this.registerDomEvent(this.contentEl, 'mouseover', (evt) => {
      const link = this.linkAt(evt)
      if (link) this.app.workspace.trigger('hover-link', { event: evt, source: VIEW_TYPE, hoverParent: this, ...link })
    })
    this.show(this.app.workspace.getActiveFile())
    if (this.path === undefined) this.render()
  }

  private show(file: TFile | null) {
    // Keep the last hex while browsing other notes.
    const folder = file && mapFolder(file.path)
    if (!folder || !this.app.vault.getFolderByPath(`${folder}/hexes`)) return
    this.path = file.path
    this.render()
  }

  private render() {
    const el = this.contentEl
    el.empty()
    this.removeChild(this.tables)
    this.tables = this.addChild(new Component())
    if (this.path === undefined) {
      el.createDiv({ cls: 'hexcrawl-empty', text: 'Not a hex note' })
      return
    }
    const shown = renderNote(el, this.app, this.path)
    if (!shown) return
    this.renderInfo(el, shown.hex, shown.map)
    this.renderTables(el, shown.hex)
  }

  private renderTables(el: HTMLElement, hex: Hex) {
    for (const table of hex.tables) {
      const details = el.createEl('details', { cls: 'hexcrawl-table' })
      details.createEl('summary', {
        text: `${table.category[0]?.toUpperCase()}${table.category.slice(1)}: ${table.file.basename}`,
      })
      const { path } = table.file
      details.addEventListener('toggle', () => {
        if (details.open) this.openTables.add(path)
        else this.openTables.delete(path)
      })
      // Lazily: Dice Roller misreads `innerText` inside a closed <details>.
      details.addEventListener('toggle', () => void this.renderTable(details, table), { once: true })
      details.open = this.openTables.has(path) // fires `toggle` after the listeners are attached
    }
  }

  private async renderTable(parent: HTMLElement, table: Table) {
    const { metadataCache, vault } = this.app
    const component = this.tables
    const { path } = table.file
    const text = await vault.cachedRead(table.file)
    const body = text.slice(metadataCache.getFileCache(table.file)?.frontmatterPosition?.end.offset ?? 0)
    const lookup = table.block
      ? `\`dice: [[${metadataCache.fileToLinktext(table.file, path)}^${table.block}]]\`\n\n`
      : ''
    const el = parent.createDiv({ attr: { 'data-source-path': path } })
    // Text, not an embed; Dice Roller skips markdown whose sourcePath isn't a file.
    await MarkdownRenderer.render(this.app, lookup + body, el, path, component)
  }

  private renderInfo(el: HTMLElement, hex: Hex, map: HexMap) {
    const info = el.createDiv({ cls: 'hexcrawl-info' })
    this.link(info.createDiv({ text: 'Map: ' }), map.file.basename, map.file.path)
    info.createEl('h4', { text: [hex.id, hex.terrain?.name].filter(Boolean).join(' · ') })
    if (hex.region) this.link(info.createDiv({ text: 'Region: ' }), hex.region.basename, hex.region.path)
    if (hex.namedPaths.length > 0) {
      const paths = info.createDiv({ text: 'On: ' })
      hex.namedPaths.forEach((path, i) => {
        if (i > 0) paths.appendText(', ')
        this.link(paths, path.basename, path.path)
      })
    }
    if (hex.pois.length === 0) return
    const list = info.createEl('ul')
    for (const poi of hex.pois) {
      const item = list.createEl('li')
      this.link(item, poi.name, `${hex.file.path}#${poi.name}`)
      item.createSpan({ cls: 'hexcrawl-muted', text: ` ${poi.type}${poi.obvious ? ', obvious' : ''}` })
    }
  }

  private link(parent: HTMLElement, text: string, linktext: string) {
    parent.createEl('a', { cls: 'internal-link', text, href: linktext, attr: { 'data-href': linktext } })
  }

  private linkAt(evt: MouseEvent) {
    const targetEl = evt.target instanceof Element ? evt.target.closest<HTMLElement>('a.internal-link') : null
    const linktext = targetEl?.dataset.href ?? targetEl?.getAttribute('href')
    const sourcePath = targetEl?.closest<HTMLElement>('[data-source-path]')?.dataset.sourcePath ?? this.path
    return targetEl && linktext && sourcePath !== undefined ? { linktext, targetEl, sourcePath } : undefined
  }
}
