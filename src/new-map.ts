import { Modal, normalizePath, Notice, Setting, type App } from 'obsidian'

// `radius` too, so switching to flower needs no new key.
const MAP_NOTE = `---
layout: classic
orientation: pointy
columns: 12
rows: 10
radius: 3
tables:
---

\`\`\`hexcrawl
\`\`\`
`
const SUBFOLDERS = ['hexes', 'terrains', 'regions', 'paths', 'tables']

export class NewMapModal extends Modal {
  override onOpen() {
    this.titleEl.setText('Create hex map')
    const parent = this.app.workspace.getActiveFile()?.parent?.path ?? ''
    let folder = parent === '/' || parent === '' ? '' : `${parent}/`
    const submit = () => {
      this.close()
      void createMap(this.app, normalizePath(folder))
    }
    new Setting(this.contentEl)
      .setName('Folder')
      .setDesc('The map note is named after the folder.')
      .addText((text) => {
        text.setValue(folder).onChange((value) => (folder = value))
        text.inputEl.addEventListener('keydown', (evt) => evt.key === 'Enter' && submit())
      })
    new Setting(this.contentEl).addButton((button) => button.setButtonText('Create').setCta().onClick(submit))
  }

  override onClose() {
    this.contentEl.empty()
  }
}

async function createMap(app: App, folder: string) {
  const name = folder.split('/').pop()
  if (!name) {
    new Notice('Give the map a folder name')
    return
  }
  const path = `${folder}/${name}.md`
  try {
    for (const sub of SUBFOLDERS)
      if (!app.vault.getFolderByPath(`${folder}/${sub}`)) await app.vault.createFolder(`${folder}/${sub}`)
    const file = app.vault.getFileByPath(path) ?? (await app.vault.create(path, MAP_NOTE))
    await app.workspace.getLeaf().openFile(file)
  } catch (error) {
    new Notice(`Couldn't create ${path}: ${String(error)}`)
  }
}
