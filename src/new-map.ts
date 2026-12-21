import { normalizePath, Notice, Setting, type App } from 'obsidian'
import { createNote, FormModal, frontmatter, refuse } from './form'

const SUBFOLDERS = ['hexes', 'terrains', 'regions', 'paths', 'tables']
const CODE_BLOCK = '\n```hexcrawl\n```\n'

export function newMap(app: App) {
  const parent = app.workspace.getActiveFile()?.parent?.path ?? ''
  let folder = parent === '/' || parent === '' ? '' : `${parent}/`
  // All of them, so switching layout later needs no new key.
  const keys = { layout: 'classic', orientation: 'pointy', columns: 12, rows: 10, radius: 3 }
  new FormModal(app, 'Create hex map', (el) => {
    new Setting(el)
      .setName('Folder')
      .setDesc('The map note is named after the folder.')
      .addText((text) => text.setValue(folder).onChange((v) => (folder = v)))
    const layoutSetting = new Setting(el).setName('Layout')
    new Setting(el).setName('Orientation').addDropdown((dropdown) =>
      dropdown
        .addOptions({ pointy: 'Pointy', flat: 'Flat' })
        .setValue(keys.orientation)
        .onChange((v) => (keys.orientation = v))
    )
    const size = (name: string, key: 'columns' | 'rows' | 'radius', desc: string) =>
      new Setting(el)
        .setName(name)
        .setDesc(desc)
        .addText((text) => text.setValue(String(keys[key])).onChange((v) => (keys[key] = Number(v))))
    const classic = [size('Columns', 'columns', '1 to 99'), size('Rows', 'rows', '1 to 99')]
    const flower = [size('Radius', 'radius', 'Rings around the centre hex, 1 to 10')]
    const show = () => {
      for (const s of classic) s.settingEl.toggle(keys.layout === 'classic')
      for (const s of flower) s.settingEl.toggle(keys.layout === 'flower')
    }
    layoutSetting.addDropdown((dropdown) =>
      dropdown
        .addOptions({ classic: 'Classic', flower: 'Flower' })
        .setValue(keys.layout)
        .onChange((v) => {
          keys.layout = v
          show()
        })
    )
    show()
    return () => {
      const [max, sizes] = keys.layout === 'classic' ? [99, [keys.columns, keys.rows]] : [10, [keys.radius]]
      if (!sizes.every((n) => Number.isInteger(n) && n >= 1 && n <= max))
        return refuse(`Sizes must be whole numbers from 1 to ${max}`)
      return createMap(app, normalizePath(folder), frontmatter({ ...keys, tables: null }) + CODE_BLOCK)
    }
  }).open()
}

async function createMap(app: App, folder: string, text: string) {
  const name = folder.split('/').pop()
  if (!name) return refuse('Give the map a folder name')
  try {
    for (const sub of SUBFOLDERS)
      if (!app.vault.getFolderByPath(`${folder}/${sub}`)) await app.vault.createFolder(`${folder}/${sub}`)
  } catch (error) {
    new Notice(`Couldn't create ${folder}: ${String(error)}`)
    return
  }
  await createNote(app, `${folder}/${name}.md`, text)
}
