import { FuzzySuggestModal, Notice, Setting, TFile, TFolder, Vault, type App, type PaneType } from 'obsidian'
import { createNote, FormModal, frontmatter, link, refuse, type Submit } from './form'
import { mapNotes, readMap, type HexMap } from './vault-map'

type NoteForm = (el: HTMLElement, map: string) => Submit

const DEFAULT_COLOUR = '#808080'

export const NOTE_KINDS = [
  { id: 'new-terrain', name: 'New terrain', label: 'Terrain', icon: 'mountain', open: newTerrain },
  { id: 'new-region', name: 'New region', label: 'Region', icon: 'map', open: newRegion },
  { id: 'new-path-type', name: 'New path type', label: 'Path type', icon: 'waves', open: newPathType },
  { id: 'new-named-path', name: 'New named path', label: 'Named path', icon: 'route', open: newNamedPath },
  { id: 'new-table', name: 'New table', label: 'Table', icon: 'dices', open: newTable },
] as const

function newTerrain(app: App, folder?: string) {
  openNoteForm(app, 'New terrain', folder, (el, map) => {
    const name = nameField(el)
    let colour = DEFAULT_COLOUR
    let icon = ''
    new Setting(el).setName('Colour').addColorPicker((picker) => picker.setValue(colour).onChange((v) => (colour = v)))
    new Setting(el)
      .setName('Icon')
      .setDesc('Optional: text or an emoji.')
      .addText((text) => text.onChange((v) => (icon = v.trim())))
    return () => save(app, map, 'terrains', name(), frontmatter({ colour, ...(icon ? { icon } : {}) }))
  })
}

function newRegion(app: App, folder?: string) {
  openNoteForm(app, 'New region', folder, (el, map) => {
    const name = nameField(el)
    return () => save(app, map, 'regions', name(), frontmatter({ tables: null }))
  })
}

function newPathType(app: App, folder?: string) {
  openNoteForm(app, 'New path type', folder, (el, map) => {
    const name = nameField(el)
    let colour = DEFAULT_COLOUR
    let directed = false
    new Setting(el).setName('Colour').addColorPicker((picker) => picker.setValue(colour).onChange((v) => (colour = v)))
    new Setting(el)
      .setName('Directed')
      .setDesc('The path only runs from>to, like a river.')
      .addToggle((toggle) => toggle.onChange((v) => (directed = v)))
    return () => save(app, map, 'paths', name(), frontmatter({ colour, ...(directed ? { directed } : {}) }))
  })
}

function newNamedPath(app: App, folder?: string) {
  openNoteForm(app, 'New named path', folder, (el, map) => {
    const name = nameField(el)
    const type = pickNote(el, 'Path type', notesIn(app, `${map}/paths`))
    let [from, to] = ['', '']
    new Setting(el).setName('From hex').addText((text) => text.setPlaceholder('0304').onChange((v) => (from = v)))
    new Setting(el).setName('To hex').addText((text) => text.setPlaceholder('0810').onChange((v) => (to = v)))
    return () => {
      const path = `${map}/named-paths/${name()}.md`
      const typeFile = type()
      const hexes = readMap(app, map)?.hexes
      const [fromFile, toFile] = [from, to].map((id) => hexes?.get(id.trim())?.file)
      if (!typeFile) return refuse(`Pick a path type; add one in ${map}/paths first`)
      if (!fromFile || !toFile) return refuse(`From and to must be hexes on the map with a note in ${map}/hexes`)
      const text = frontmatter({
        type: link(app, typeFile, path),
        from: link(app, fromFile, path),
        to: link(app, toFile, path),
      })
      return save(app, map, 'named-paths', name(), text)
    }
  })
}

function newTable(app: App, folder?: string) {
  openNoteForm(app, 'New table', folder, (el, map) => {
    const name = nameField(el)
    let category = ''
    let dice = '1d6'
    new Setting(el)
      .setName('Category')
      .setDesc('Tables are grouped by it, such as weather or encounters.')
      .addText((text) => text.onChange((v) => (category = v.trim())))
    new Setting(el).setName('Dice').addText((text) => text.setValue(dice).onChange((v) => (dice = v.trim())))
    return () => {
      if (!category) return refuse('Give the table a category')
      const body = `\n| \`dice: ${dice}\` | Result |\n| --- | --- |\n| 1 | |\n\n^table\n`
      return save(app, map, 'tables', name(), frontmatter({ category }) + body)
    }
  })
}

export function newHex(app: App, map: HexMap, id: string, newLeaf: PaneType | boolean) {
  const path = `${map.folder}/hexes/${id}.md`
  new FormModal(app, `New hex ${id}`, (el) => {
    const terrain = pickNote(el, 'Terrain', notesIn(app, `${map.folder}/terrains`))
    const region = pickNote(el, 'Region', notesIn(app, `${map.folder}/regions`))
    return () => {
      const [terrainFile, regionFile] = [terrain(), region()]
      const text = frontmatter({
        terrain: terrainFile ? link(app, terrainFile, path) : null,
        region: regionFile ? link(app, regionFile, path) : null,
        paths: null,
        tables: null,
      })
      void createNote(app, path, text, newLeaf)
    }
  }).open()
}

function openNoteForm(app: App, title: string, folder: string | undefined, build: NoteForm) {
  const open = (map: string) => new FormModal(app, `${title} in ${map.split('/').pop()}`, (el) => build(el, map)).open()
  const maps = mapFolders(app)
  const active = app.workspace.getActiveFile()?.path
  const map = folder ?? maps.find((f) => active?.startsWith(`${f}/`)) ?? (maps.length === 1 ? maps[0] : undefined)
  if (map) open(map)
  else if (maps.length === 0) new Notice('No hex map in this vault; create one with "Create hex map"')
  else new MapSuggest(app, maps, open).open()
}

class MapSuggest extends FuzzySuggestModal<string> {
  constructor(
    app: App,
    private readonly maps: string[],
    private readonly choose: (map: string) => void
  ) {
    super(app)
    this.setPlaceholder('Which map?')
  }

  override getItems() {
    return this.maps
  }

  override getItemText(map: string) {
    return map
  }

  override onChooseItem(map: string) {
    this.choose(map)
  }
}

function nameField(el: HTMLElement): () => string {
  let name = ''
  new Setting(el).setName('Name').addText((text) => {
    text.onChange((v) => (name = v.trim()))
    // Deferred, or the modal's opening takes the focus back.
    window.setTimeout(() => text.inputEl.focus())
  })
  return () => name
}

function pickNote(el: HTMLElement, label: string, files: TFile[]): () => TFile | undefined {
  let path = ''
  new Setting(el).setName(label).addDropdown((dropdown) => {
    dropdown.addOption('', '(none)')
    for (const file of files) dropdown.addOption(file.path, file.basename)
    dropdown.onChange((v) => (path = v))
  })
  return () => files.find((file) => file.path === path)
}

async function save(app: App, folder: string, sub: string, name: string, text: string) {
  if (!name) return refuse('Give the note a name')
  const path = `${folder}/${sub}/${name}.md`
  if (app.vault.getFileByPath(path)) new Notice(`${path} already exists; opening it`)
  await createNote(app, path, text)
}

function mapFolders(app: App): string[] {
  return app.vault
    .getAllLoadedFiles()
    .filter((f): f is TFolder => f instanceof TFolder && !f.isRoot())
    .filter((f) => mapNotes(app, f.path))
    .map((f) => f.path)
    .sort()
}

function notesIn(app: App, folder: string): TFile[] {
  const files: TFile[] = []
  const root = app.vault.getFolderByPath(folder)
  if (root) Vault.recurseChildren(root, (f) => f instanceof TFile && f.extension === 'md' && files.push(f))
  return files.sort((a, b) => a.basename.localeCompare(b.basename))
}
