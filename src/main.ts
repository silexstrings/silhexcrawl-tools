import { Plugin } from 'obsidian'
import { HexcrawlBlock } from './code-block'
import { HexView, VIEW_TYPE } from './hex-view'

export default class HexcrawlNavigator extends Plugin {
  override onload() {
    this.registerView(VIEW_TYPE, (leaf) => new HexView(leaf))
    this.registerMarkdownCodeBlockProcessor('hexcrawl', (_source, el, ctx) =>
      ctx.addChild(new HexcrawlBlock(el, this.app, ctx.sourcePath))
    )
    this.addCommand({ id: 'open-hex-flower', name: 'Open hex flower', callback: () => void this.openView() })
    this.addRibbonIcon('hexagon', 'Open hex flower', () => void this.openView())
  }

  private async openView() {
    const { workspace } = this.app
    const leaf = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getRightLeaf(false)
    if (!leaf) return
    await leaf.setViewState({ type: VIEW_TYPE, active: true })
    await workspace.revealLeaf(leaf)
  }
}
