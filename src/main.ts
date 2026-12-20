import { Plugin } from 'obsidian'
import { mapFolder, readMap } from './vault-map'

export default class HexcrawlNavigator extends Plugin {
  override onload() {
    // ponytail: step 3 check only; the sidebar view replaces this in step 4.
    this.registerEvent(
      this.app.workspace.on('file-open', (file) => {
        const folder = file && mapFolder(file.path)
        if (folder) console.log('hexcrawl', readMap(this.app, folder))
      })
    )
  }
}
