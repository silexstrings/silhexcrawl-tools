# silHexCrawl Tools

An Obsidian plugin for hexcrawls kept as one note per hex. It shows the hex you're on as a clickable **hex flower**
(the hex and its six neighbours), draws the whole map in the map note, and lists the hex's roll tables so the
[Dice Roller](https://github.com/javalent/dice-roller) plugin can roll them. It works on desktop and on mobile.

## Using it

- **Sidebar:** run **Open hex flower** (or click the hexagon in the ribbon). Open a hex note and the sidebar shows:
  - its flower;
  - a link to the whole map;
  - the hex's region, named paths and points of interest;
  - its roll tables.

  On the map note it shows the whole map. Other notes leave the last hex in place, so you can read a region or an NPC
  without losing your place.

- **Code block:** an empty `hexcrawl` code block draws the flower in a hex note, or the whole map in the map note. It
  redraws when any note of the map changes.

  ````markdown
  ```hexcrawl

  ```
  ````

- **Tap or click a hex** to open its note. A hex with no note yet gets one, `hexes/<id>.md`, with blank `terrain`,
  `region`, `paths` and `tables` keys to fill in.
- **Long-press (mobile) or right-click (desktop)** a hex with a note for a menu of the hex, its region, named paths
  and POIs. On desktop a hover tooltip shows the same.
- **Create hex map** asks for a folder and creates it with `hexes/`, `terrains/`, `regions/`, `paths/` and `tables/`,
  plus the map note with every key at its default. An existing map note is opened, never overwritten.

Problems in the notes (a broken link, an unquoted colour, a hex off the map) are listed under the flower or map. The
key in question is ignored; a hex off the map or a table without a `category` is skipped.

## Vault format

```
Haran megye/
  Haran megye.md      the map note: named after its folder
  hexes/0207.md       one note per hex, named CCRR (column, row)
  terrains/Swamp.md
  regions/Új Láp.md
  paths/River.md      path types
  named-paths/Habzó folyó.md
  tables/Weather.md
```

Subfolders inside these folders are fine. Every link in frontmatter is quoted (`"[[Swamp]]"`), because YAML reads
an unquoted `[[` as a list. Colours are quoted too, because YAML reads `#` as the start of a comment. Single or
double quotes both work.

### Map note

All keys are optional; the defaults are shown.

```yaml
layout: classic # classic | flower
orientation: pointy # pointy | flat
columns: 12 # classic only, 1 to 99
rows: 10 # classic only, 1 to 99
radius: 3 # flower only: rings around the centre hex, 1 to 10
tables:
  - '[[Weather]]'
```

- **classic** is a `columns` × `rows` rectangle, ids `0101` to `1210`.
- **flower** is the hexes within `radius` steps of the centre. The ids are the same CCRR ids: the centre of a
  radius-3 flower is `0404`.
- Each layout reads only its own size keys, so you can switch `layout` without deleting the other ones.

### Hex sides

Paths name hex sides by number, in the map's own orientation; `0` is the middle of the hex.

| Side | pointy | flat |
| ---- | ------ | ---- |
| 1    | NE     | N    |
| 2    | E      | NE   |
| 3    | SE     | SE   |
| 4    | SW     | S    |
| 5    | W      | SW   |
| 6    | NW     | NW   |

Pointy maps shift even rows half a hex to the right; flat maps shift even columns half a hex down.

### Hex note

```yaml
terrain: '[[Swamp]]'
region: '[[Új Láp]]'
paths:
  - '[[River]] 3>1' # from side 3 to side 1
  - '[[Road]] 4>0' # ends in the middle of the hex
tables:
  - '[[Swamp encounters]]'
icon: '🏚️' # optional; replaces the terrain's icon and image
image: '[[denfast.png]]' # optional; replaces the terrain's icon and image
```

Every key is optional, and a blank key counts as unset. **Points of interest** are the note's `##` headings. A
`#poi/<type>` tag under a heading sets its type, and `#obvious` marks it as visible from a distance (gold dot):

```markdown
## Denfast Farm

#poi/farm #obvious
```

### Terrain, region and path type notes

```yaml
# terrains/Forest.md
colour: '#4a7c3a'
icon: '🌲' # optional: text or emoji
image: '[[forest.png]]' # optional: a vault image, clipped to the hex

# regions/Új Láp.md
tables:
  - '[[Swamp encounters]]'

# paths/River.md
colour: '#3b82f6'
directed: true # optional: the path only runs from>to (a river's flow)
```

A region's border is drawn dashed.

### Named paths

A note in `named-paths/` names a stretch of a path type, for example a river:

```yaml
type: '[[River]]'
from: '[[1010]]'
to: '[[0206]]'
```

Every hex on the shortest run of that path type between `from` and `to` lists it. If no route connects them, you
get a warning. Paths that cross a hex side to side, without passing through the middle, don't connect to each other.

## Roll tables

A table note has a `category` and a markdown table whose first header is a `dice:` code. A `^table` block id after
the table lets you roll it with one tap:

```markdown
---
category: weather
---

| `dice: 2d6` | Weather |
| ----------- | ------- |
| 2-5         | Rain    |
| 6-12        | Clear   |

^table
```

- The sidebar lists the tables of the hex, its region and its map, grouped by category. Within a category the hex's
  come first, then the region's, then the map's. A table listed at more than one level appears once.
- Each table is collapsed until you open it. Open, it shows the note. If the table has a
  `^table` block id, a result line comes above it.
- **Reading a rolled table:** the line above the table is the result. One roll picks the row and rolls that row's own
  dice codes. The table below is the note itself: Dice Roller rolls each of its dice codes once, separately, when it's
  drawn. They don't depend on the result line or on each other, and each button rerolls only its own cell.
- **Nested rolls:** a row that should roll another table names it as a dice code, not a link. The target table needs
  a `^table` block id.

  ```markdown
  | 1-20 | `dice: 1d4` farmers `dice: [[Reaction^table]]` |
  ```

  This gives "3 farmers 😐 Undecided, neutral". The nested result appears in the result line, not in Dice Roller's
  notification.

- An encounter check such as "1 in 6 per watch" isn't rolled for you.

## Installing

**With [BRAT](https://github.com/TfTHacker/obsidian42-brat)** (desktop and mobile): install BRAT from the community
plugins, run **BRAT: Add a beta plugin for testing**, enter `silexstrings/silhexcrawl-tools`, and turn on
**silHexCrawl Tools** under Settings → Community plugins. BRAT updates it when a new release comes out.

**By hand:** the plugin is three files, `main.js`, `manifest.json` and `styles.css`, from a
[release](https://github.com/silexstrings/silhexcrawl-tools/releases) or a local build. They go in
`<vault>/.obsidian/plugins/silhexcrawl-tools/`. Then turn on **silHexCrawl Tools** under Settings → Community
plugins.

**Mobile:** copy the three built files there through whatever syncs the vault: Obsidian Sync with "Installed
community plugins" on, Syncthing or another folder-sync app, or USB. A symlink doesn't survive sync.
`yarn deploy <vault>` builds and copies the three files into that vault, replacing a symlinked plugin folder with
a real one.

## Development

Node 22 (`nvm use`) and yarn 1.

```sh
yarn                # install
yarn dev            # build main.js and rebuild on every change
yarn build          # type-check and build for release
yarn lint && yarn typecheck && yarn test   # before pushing
```

For desktop testing, symlink the repo to `<vault>/.obsidian/plugins/silhexcrawl-tools`. To reload on every build,
add pjeby's [Hot Reload](https://github.com/pjeby/hot-reload) plugin. Otherwise use **Reload app without saving**.

Conventions are in `STYLE.md`; the design is in `docs/plans/PLAN_silhexcrawl_tools.md`.

## Releasing

GitLab is the main repo; it push-mirrors every branch and tag to the public GitHub repo, where BRAT reads releases.

1. Bump the version in `manifest.json` and `package.json`, and add it to `versions.json` with the lowest Obsidian
   version it needs (`minAppVersion`).
2. Commit, then tag with the bare version and push: `git tag 0.1.1 && git push && git push --tags`. No `v` prefix:
   BRAT and Obsidian match the tag against the manifest's `version`.
3. The mirror copies the tag to GitHub, where `.github/workflows/release.yml` builds and publishes a release with
   `main.js`, `manifest.json` and `styles.css` attached.

Later, the **community plugin store** needs a PR to `obsidianmd/obsidian-releases` that adds the plugin to
`community-plugins.json`, and a pass through Obsidian's review guidelines. Review takes weeks.
