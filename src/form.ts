import { Modal, Notice, Setting, type App, type PaneType, type TFile } from 'obsidian'

// false keeps the form open.
export type Submit = () => boolean | void | Promise<boolean | void>

export class FormModal extends Modal {
  constructor(
    app: App,
    private readonly title: string,
    private readonly build: (el: HTMLElement) => Submit
  ) {
    super(app)
  }

  override onOpen() {
    this.titleEl.setText(this.title)
    const submit = this.build(this.contentEl)
    const run = async () => {
      if ((await submit()) !== false) this.close()
    }
    this.contentEl.addEventListener('keydown', (evt) => {
      if (evt.key !== 'Enter' || !(evt.target instanceof HTMLInputElement)) return
      evt.preventDefault()
      void run()
    })
    new Setting(this.contentEl).addButton((button) => button.setButtonText('Create').setCta().onClick(run))
  }

  override onClose() {
    this.contentEl.empty()
  }
}

// JSON strings are valid YAML, so `#` and `[[` survive.
export function frontmatter(entries: Record<string, string | number | boolean | null>): string {
  const lines = Object.entries(entries).map(([key, value]) =>
    value === null ? `${key}:` : `${key}: ${typeof value === 'string' ? JSON.stringify(value) : value}`
  )
  return `---\n${lines.join('\n')}\n---\n`
}

export function link(app: App, file: TFile, sourcePath: string): string {
  return `[[${app.metadataCache.fileToLinktext(file, sourcePath)}]]`
}

export async function createNote(app: App, path: string, text: string, newLeaf: PaneType | boolean = false) {
  try {
    const folder = path.slice(0, path.lastIndexOf('/'))
    if (folder && !app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder)
    const file = app.vault.getFileByPath(path) ?? (await app.vault.create(path, text))
    await app.workspace.getLeaf(newLeaf).openFile(file)
  } catch (error) {
    new Notice(`Couldn't create ${path}: ${String(error)}`)
  }
}

export function refuse(message: string): false {
  new Notice(message)
  return false
}
