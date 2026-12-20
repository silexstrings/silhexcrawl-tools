import { MarkdownRenderChild, type App } from 'obsidian'
import { renderNote } from './render-map'
import { watchMap } from './vault-map'

// Obsidian doesn't re-run the processor when another note of the map changes.
export class HexcrawlBlock extends MarkdownRenderChild {
  constructor(
    containerEl: HTMLElement,
    private readonly app: App,
    public path: string
  ) {
    super(containerEl)
  }

  override onload() {
    watchMap(this, this.app, () => this.render())
    this.render()
  }

  private render() {
    this.containerEl.empty()
    renderNote(this.containerEl, this.app, this.path)
  }
}
