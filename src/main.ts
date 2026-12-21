import { Plugin } from 'obsidian'
import { HexcrawlBlock } from './code-block'
import { HexView, VIEW_TYPE } from './hex-view'
import { newMap } from './new-map'
import { NOTE_KINDS } from './new-note'

export default class SilHexCrawlTools extends Plugin {
  override onload() {
    this.registerView(VIEW_TYPE, (leaf) => new HexView(leaf))
    this.registerHoverLinkSource(VIEW_TYPE, { display: 'silHexCrawl Tools', defaultMod: false })
    this.registerMarkdownCodeBlockProcessor('hexcrawl', (_source, el, ctx) =>
      ctx.addChild(new HexcrawlBlock(el, this.app, ctx.sourcePath))
    )
    this.addCommand({ id: 'open-hex-flower', name: 'Open hex flower', callback: () => void this.openView() })
    this.addCommand({ id: 'create-hex-map', name: 'Create hex map', callback: () => newMap(this.app) })
    for (const { id, name, open } of NOTE_KINDS) this.addCommand({ id, name, callback: () => open(this.app) })
    this.addRibbonIcon('hexagon', 'Open hex flower', () => void this.openView())
    // Add the flower as a background tab in the right sidebar, so a fresh device (or mobile layout) has it.
    this.app.workspace.onLayoutReady(() => {
      if (this.app.workspace.getLeavesOfType(VIEW_TYPE).length) return
      void this.app.workspace.getRightLeaf(false)?.setViewState({ type: VIEW_TYPE, active: false })
    })
  }

  private async openView() {
    const { workspace } = this.app
    const leaf = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getRightLeaf(false)
    if (!leaf) return
    await leaf.setViewState({ type: VIEW_TYPE, active: true })
    await workspace.revealLeaf(leaf)
  }
}
