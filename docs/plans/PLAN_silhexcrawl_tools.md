# silHexCrawl Tools: an Obsidian plugin

## Context

Your hexcrawls already live in the vault as one note per hex (`Haran megye/hexes/0304.md`), with `paths/`,
`named-paths/`, `regions/`, `tables/` and `terrains/` next to them. Moving between hexes today means remembering ids
and looking them up. The plugin shows each hex note's neighbours as a clickable **hex flower**, shows the whole map
for the map note, and lists the hex's roll tables so the Dice Roller plugin can roll them. It should work on the
Android tablet app.

It's a new, navigation-only plugin in a **sibling repo**, `~/Work/ttrpg/obsidian-hexcrawl` (you set up GitLab). It
doesn't share code with `hexcrawl-core`: Obsidian's `metadataCache` already parses the frontmatter, links, headings
and tags, so the only code the plugin needs is the grid maths and the SVG.

## Vault format: no changes to existing notes

The current format is read as it is. The map note gets new frontmatter keys, all optional, with defaults that match
Haran megye today:

```yaml
layout: classic        # classic | flower
orientation: pointy    # pointy | flat
columns: 12            # classic
rows: 10               # classic
radius: 3              # flower: rings around the centre hex, 1 to 10
```

- **Each size key belongs to one layout.** `columns` and `rows` are read only for `classic`, and `radius` only for
  `flower`. The other layout's keys are ignored, so switching `layout` back and forth doesn't mean deleting keys.

- **The map is found from the note.** A note in `<map>/hexes/` is a hex, and `<map>/<map>.md` is its map. Subfolders
  count, the same as in `hexcrawl-core`.
- **Ids stay CCRR.** A flower of radius N is a (2N+1)×(2N+1) grid clipped to the hexes within N steps of the centre,
  `pad(N+1)pad(N+1)`. The ids and the neighbour maths are the same as on a classic map.
- **Pointy** works exactly like `hexcrawl-core/src/hex-grid.ts`: even rows sit half a hex to the right, and sides
  1–6 are NE, E, SE, SW, W, NW. **Flat** shifts even columns half a hex down, and sides 1–6 are N, NE, SE, S, SW, NW.
  A path's `2>5` means the side numbers of the map's own orientation (record this in the README).
- **Terrain art (new, optional):** `icon: "🌲"` (text or emoji) or `image: "[[forest.png]]"` (a vault image, clipped
  to the hex). A terrain without either shows only its colour. The ASCII tile is ignored.
- **Hex art (new, optional):** the same `icon` or `image` in a hex note replaces its terrain's icon and image (both,
  so a terrain icon isn't drawn over the hex's picture). The terrain colour stays.

## Files

```
obsidian-hexcrawl/
  manifest.json        id silhexcrawl-tools, isDesktopOnly: false
  package.json         esbuild, typescript, obsidian, vitest; nothing at runtime
  esbuild.config.mjs   from obsidian-sample-plugin
  styles.css           only Obsidian CSS variables, so every theme works
  src/main.ts          registers the view, the code block, the "Open hex flower" and "Create hex map" commands, the ribbon icon
  src/grid.ts          ids, neighbour(id, side, orientation), distance, onMap(map, id), mapIds, sideAngle, centre(id) as x,y, tracePath
  test/grid.test.ts    the one test file: neighbours in both orientations, flower membership, distance, path tracing
  src/vault-map.ts     hex note → map folder → { settings, hexes } read from metadataCache
  src/render-map.ts    draws an SVG of a set of ids (the flower: the centre plus its 6 neighbours; the map: all)
  src/hex-view.ts      the sidebar ItemView: flower, hex info, tables
  src/code-block.ts    the `hexcrawl` code block, redrawn when a note of its map changes
  src/new-map.ts       the "Create hex map" command's form: folder, layout, orientation, size
  src/form.ts          FormModal, frontmatter(), link(), createNote(): shared by the creation forms
  src/new-note.ts      the creation forms: hex, terrain, region, path type, named path, table; the map picker
  README.md            install, format, publishing
  STYLE.md             conventions (done)
  CLAUDE.md            short; points at STYLE.md and this plan
```

## Behaviour

- **Reading:** `vault-map.ts` reads the frontmatter from `metadataCache.getFileCache(file)` and resolves links with
  `getFirstLinkpathDest(link, sourcePath)`, so path links like `[[03-world/.../Goblins|Goblins]]` work for free.
  POIs are `##` headings from `cache.headings`, and the `#poi/…` and `#obvious` tags in `cache.tags` between one
  heading and the next. Rebuild on `metadataCache.on('changed')` for files in the map folder. On startup
  the restored leaves open before the cache is indexed, so they draw at once and draw again on the first metadataCache
  `resolved` event.
- **One renderer, two places** (`render-map.ts`):
  - **Sidebar view** (right leaf) follows `workspace.on('file-open')` (`active-leaf-change` misses a new file in the
    same leaf). On a hex note it shows the flower, a link to the map note, the hex's region, named paths and POIs as
    links, then its tables. On the map note it shows the whole map. On a note outside any map it keeps what it showed;
    with nothing shown yet it says "Not a hex note".
  - **The `hexcrawl` code block** draws the flower in a hex note, or the whole map in the map note.
- **Each hex draws** the terrain fill (its `colour`), the icon or image, the id, paths as lines from the centre to
  each side in the path type's `colour` (side-by-side lanes copied from `hexcrawl-core/src/hex-paths.ts` `lane()`), a
  dashed region border wherever the neighbouring hex has another region, and a dot if the hex has POIs (gold if one
  is `#obvious`).
- **Tapping:**
  - A tap or click opens the hex note in the same leaf, so the sidebar follows.
  - If the hex has no note yet, the tap opens a form with terrain and region dropdowns, then creates
    `hexes/<id>.md` with those and blank `paths` and `tables` keys; a blank key counts as unset. Cancel creates
    nothing.
  - Hexes off the map aren't drawn.
- **Creating a map:** the "Create hex map" command asks for a folder path (the active note's folder to start with),
  creates `hexes/`, `terrains/`, `regions/`, `paths/` and `tables/` in it, and the map note named after the folder
  with every map key at its default, a blank `tables` and an empty `hexcrawl` code block. An existing map note is
  opened, never overwritten.
- **Details without hover:** a long-press on Android (the `contextmenu` event) or a right-click on desktop opens an
  Obsidian `Menu` listing the hex's region, named paths and POIs, and each item opens its note. Desktop also gets an
  SVG `<title>` tooltip.
- **Named paths:** a hex is on a named path when it lies between `from` and `to` along that path type. The tracing
  is ported from `hexcrawl-core` `note-readers.ts`/`hex-map.ts`, generalised to both orientations. A named-path
  note in `named-paths/` has `type: "[[River]]"`, `from: "[[0304]]"` and `to: "[[0810]]"`.
- **Tables:**
  - Collect `tables` from the hex, its region and the map, and list them all, grouped by `category`. Within a group
    the most specific comes first (hex, then region, then map), the order the web tool picks from. A table listed at
    two levels appears once.
  - Each table is a collapsed `<details>` with the table note embedded through `MarkdownRenderer.render`, so Dice
    Roller turns its `` `dice: 2d6` `` header into a roll button.
  - If the table note has a block id after the table (`^table`), the header also gets
    `` `dice: [[Table^table]]` ``: one tap rolls and shows the result row (Dice Roller's lookup tables). Checked in
    step 1: it works in a plugin view.
  - Render with the table note's path as `sourcePath`, so its links resolve from it: Dice Roller (11.3.2) skips
    markdown whose `sourcePath` isn't a vault file, so an empty path leaves inline `` `dice:` `` codes unrolled.
  - **Nested rolls** need no plugin code. When Dice Roller rolls a lookup table, it rolls every `` `dice: …` `` in
    the result row and puts the result in its place. So a row that should roll another table names it as a dice code,
    not a link: `` `dice: 1d4` farmers `dice: [[Reaction^table]]` ``, and the target table needs its `^table` block
    id. The nested result shows in the row's result, not in the toast. Checked with Dice Roller 11.3.2 on Haranshire
    encounters. Put this in the README's format section.
  - **Reading a rolled table** (for the README): the line above the table is the result: one roll picks the row and
    rolls that row's dice. The table below is the note itself: Dice Roller rolls each of its dice codes once,
    independently, when it's drawn; they don't depend on the result line or on each other, and each one's button
    rerolls only that cell.
  - Not ported: the encounter check (`encounters: 1 in d6`). Dice Roller doesn't do it, and the play tool covers it.
- **Mobile:**
  - No Node, Electron or `fs` imports; only the Obsidian API. No React, so the bundle stays small.
  - Hexes in the sidebar flower are at least 64 px across.
  - The full map scrolls inside its box; zoom is left out until a 12×10 map turns out to be hard to use on the
    tablet.

## Steps

1. [x] **Scaffold and spike** (~0.5 day): clone obsidian-sample-plugin into the sibling folder and strip it, then
   symlink it into `night-below/.obsidian/plugins/silhexcrawl-tools`. Spike in a note: does Dice Roller roll
   `` `dice: [[Weather^table]]` `` and does `MarkdownRenderer` output inside a plugin view get its buttons?
2. [x] **`grid.ts` and its test** (~0.5 day).
3. [x] **`vault-map.ts`** (~0.5 day): read Haran megye and log the result.
4. [x] **`render-map.ts`, the code block and the sidebar view** (~1 day).
5. [x] **Tables, the long-press menu and creating missing hexes** (~0.5 day).
6. [x] **Named-path tracing** (~0.5 day).
7. [x] **README** with the format, testing and publishing (below).
8. [x] **Try it on the tablet.** Done 2026-12-20 on an Android tablet: the map, the sidebar flower (added to the
   right drawer at startup), taps and the long-press menu all work.
9. [ ] **Creation forms.** "Create hex map" asks for layout, orientation and size. New terrain, region, path type,
   named path and table commands open a form (`Modal` + `Setting`) for the active note's map, or a map picker when
   there isn't one, and write the note's frontmatter. The whole map shows the same five as buttons above it. A tap
   on an empty hex opens a terrain/region form. Blank `tables:` keys are safe: tables merge across hex, region and
   map, so an empty list hides nothing. Check by hand in the vault and on the tablet.

About **4 days**.

## Installing for testing

- **Desktop:**
  - `yarn dev` (esbuild watch), with the repo symlinked as above.
  - Turn on Settings → Community plugins → silHexCrawl Tools.
  - Optionally add pjeby's **Hot Reload** plugin to reload on every build; otherwise use "Reload app without saving".
- **Android tablet:** the plugin is three files, `main.js`, `manifest.json` and `styles.css`, in
  `<vault>/.obsidian/plugins/silhexcrawl-tools/`. Get them there through whatever syncs the vault:
  - **Obsidian Sync** with "Installed community plugins" on.
  - **Syncthing** or a folder-sync app, which copies `.obsidian/` too.
  - A USB copy.

  Then turn it on in the app's Community plugins settings. A symlink doesn't survive sync, so copy the built files:
  `yarn deploy <vault>` builds and copies them into that vault, replacing a symlinked plugin folder with a real one.
  For a whole test vault, deploy into a copy (`cp -r` keeps the symlink as a symlink) and move the copy.

## Routes to publishing

1. **Private:** copy the build into each vault, as above.
2. **BRAT (set up):** GitLab push-mirrors every branch and tag to the public GitHub repo
   `silexstrings/silhexcrawl-tools`, and BRAT installs from its releases. To release:
   1. Bump the version in `manifest.json` and `package.json`, and add it to `versions.json` with the lowest
      Obsidian version it needs (`minAppVersion`).
   2. Commit, then tag with the bare version and push: `git tag 0.1.1 && git push && git push --tags`. No `v`
      prefix: BRAT and Obsidian match the tag against the manifest's `version`.
   3. The mirror copies the tag to GitHub, where `.github/workflows/release.yml` checks it, builds, and publishes a
      release with `main.js`, `manifest.json` and `styles.css` attached.
3. **Community plugin store:** submit a PR to `obsidianmd/obsidian-releases` that adds an entry to
   `community-plugins.json`. It needs the GitHub releases above, a README and a LICENSE (both there), and has to pass
   Obsidian's review guidelines: no `innerHTML`, no default hotkeys, cleanup in `onunload`, and `isDesktopOnly` set
   correctly. Review takes weeks.

## Verification

- `yarn test` passes `grid.test.ts`: for both orientations, the six neighbours of an odd-row hex and an even-row hex
  (odd and even columns for flat), the opposite side round-trip, that a radius-3 flower holds 37 hexes, and that the
  corner hexes fall outside it.
- `yarn build` type-checks.
- In night-below:
  - Open `hexes/0207.md`. The sidebar flower shows 0207 with its six neighbours, Swamp-coloured, the River and Road
    lines continuing into the neighbours, the Új Láp border dashed, and a gold POI dot (Denfast Farm).
  - Tap a neighbour: its note opens and the flower re-centres.
  - Long-press shows the region, named paths and POIs.
  - Haranshire's Weather and encounter tables are listed and roll through Dice Roller.
- Open `Haran megye.md` and see the whole 12×10 map. Add `orientation: flat`, and then `layout: flower` with
  `radius: 3` on a copy of the map, and check that the map redraws live.
- On the Android tablet, after syncing the three files: the sidebar drawer shows the flower, taps navigate, and a
  long-press opens the menu.
