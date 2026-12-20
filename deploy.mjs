// Copies the built plugin into a vault: `yarn deploy <vault>`. Run `yarn build` first (the deploy script does).
// A symlinked plugin folder (the desktop dev setup) is replaced by a real one, since a symlink doesn't survive sync.
import { copyFileSync, lstatSync, mkdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

const vault = process.argv[2]
if (!vault) {
  console.error('usage: yarn deploy <vault>')
  process.exit(1)
}
const dir = join(vault, '.obsidian', 'plugins', 'hexcrawl-navigator')
if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
  unlinkSync(dir)
  console.log(`replaced symlink ${dir}`)
}
mkdirSync(dir, { recursive: true })
for (const file of ['main.js', 'manifest.json', 'styles.css']) copyFileSync(file, join(dir, file))
console.log(`deployed to ${dir}`)
