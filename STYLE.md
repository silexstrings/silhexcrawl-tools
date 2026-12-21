# Style guide

Living document. Captures the conventions the codebase follows; not a wishlist. When a rule below disagrees with what
the code does, the code is the source of truth — fix one or the other in the same MR that surfaces the gap.

Carried over from dungeoneering-v2's `STYLE.md`, with the server, database and React parts replaced by Obsidian's.

## Philosophy

> Code is primarily written for future programmers, not for the computer.

- **Readability first.** If a piece of code needs a comment to be understood, consider renaming or restructuring it so
  it explains itself. A well-named identifier beats a comment.
- **Single responsibility.** Each function and module does one thing. If you find yourself writing "and" when
  describing what something does, split it.
- **Conciseness without cleverness.** Shorter is better only when it stays immediately obvious. A longer but
  transparent solution beats a compact one that needs a study pass.
- **Optimise for the person reading six months from now** — likely yourself.

## Toolchain

TypeScript, ESM, **Node 22** (`.nvmrc`, `engines.node`). Package manager is **yarn 1.x**, a single package.

| Concern   | Tool                                                                   |
| --------- | ---------------------------------------------------------------------- |
| Formatter | Prettier 3 (`.prettierrc`)                                             |
| Linter    | **oxlint** (`.oxlintrc.json`)                                          |
| Types     | TypeScript, `strict` (`tsconfig.json`)                                 |
| Tests     | Vitest — pure logic only; nothing imports `obsidian` in a test         |
| Bundle    | esbuild → `main.js`, with `obsidian` and `@codemirror/*` as externals  |
| Runtime   | The Obsidian API. **No runtime dependencies**; no React, no UI library |

Run before pushing: `yarn lint && yarn typecheck && yarn test`. CI runs exactly that.

## Formatting

`.prettierrc` — run Prettier on save, don't hand-format around it:

- 2-space indent
- **No semicolons** (`semi: false`)
- Single quotes
- `trailingComma: es5`
- 120-column print width

`docs/` is in `.prettierignore`: Prettier reflows the plan's tables. If a line is awkward, fix the structure — don't
fight the formatter.

Two oxlint rules bite regularly:

- **`typescript/consistent-type-imports`** — type-only imports use `import type`. Mixed inline is fine:
  `import { Plugin, type TFile } from 'obsidian'`.
- **`no-unused-vars`** ignores names prefixed with `_`.

## TypeScript

`strict` plus four sharp extras. Satisfy them rather than casting around:

- **`noUncheckedIndexedAccess`** — `arr[i]` is `T | undefined`. Guard or destructure with a default; don't `!` it
  unless the index is provably in range.
- **`exactOptionalPropertyTypes`** — `{ x?: T }` is not assignable from `{ x: undefined }`. Omit the key rather than
  assigning `undefined`.
- **`noImplicitOverride`** / **`noFallthroughCasesInSwitch`** — annotate `override` (`onOpen`, `onClose`, `onload`
  all need it); end every `case` in `break`/`return`/`throw`.

**Named exports, always** (the plugin class in `main.ts` is the one default export, because Obsidian requires it).
**No path aliases.** Imports are relative and carry no extension; esbuild bundles them.

## Layout

```
src/        main.ts (registration only), one module per concern (grid, vault-map, render-map, hex-view)
test/       mirrors src/: grid.test.ts
docs/plans/ PLAN_silhexcrawl_tools.md
styles.css  the only stylesheet
manifest.json, versions.json
```

**Keep the pure logic free of `obsidian`.** `grid.ts` takes plain values and returns plain values, so it runs under
Vitest without mocking the API. Code that needs the API (`vault-map.ts`, views) turns Obsidian objects into those plain
values at its edge.

## File size & decomposition

- **Soft cap ~300 lines per file.** Crossing it is a prompt to split, not a hard error.
- **~40-line cap per function.** Growing past it usually means it is doing two things.
- **One view or one renderer per file.** A file owns its view and the small helpers used _only_ by it.
- **A helper used by a second module moves to its own file** the moment the second module needs it — not before.
- **Don't grow a file you're editing past the cap to avoid a split.** Split the part you touched out first, then make
  the change.

## Obsidian

- **Mobile is a requirement** (`isDesktopOnly: false`). No `fs`, `path`, `child_process`, `electron` or `require`;
  use the `Vault` API and `normalizePath`. Use `Platform` only where behaviour must differ.
- **Build the DOM with `createEl`, `createDiv`, `createSvg` and `setText`.** Never `innerHTML`, `outerHTML` or
  `insertAdjacentHTML`: Obsidian's review rejects them.
- **Register everything that needs cleaning up**: `this.registerEvent(...)` for workspace, vault and metadataCache
  events, `this.registerDomEvent(...)` for DOM listeners outside your own elements, `this.register(...)` for the rest.
  Then `onunload` has nothing to do by hand. Don't detach your view's leaves in `onunload`.
- **Read through `metadataCache`.** Frontmatter, headings, tags and links come from `getFileCache`; links resolve with
  `getFirstLinkpathDest(link, sourcePath)`. Don't parse YAML or links yourself.
- **Writing to the vault is rare and deliberate.** The only writes are creating notes from the forms (a missing hex,
  terrain, region, path type, named path, table) and the "Create hex map" command's folders and map note, all through
  `createNote` in `form.ts`, and they never overwrite. Any other write goes into the plan first.
- **Render markdown with `MarkdownRenderer.render`**, passing a `Component` that is unloaded with the view, so other
  plugins' post-processors (Dice Roller) run and get cleaned up.
- **Touch first.** Nothing is only on hover; a hover detail also opens on long-press (`contextmenu`). Tap targets are
  at least 64 px.
- **Commands have no default hotkeys.**

## Styling

- **All CSS lives in `styles.css`.** Inline `style` only for values that come from the vault (a terrain's `colour`).
- **Theme colours are Obsidian's CSS variables** (`--background-primary`, `--text-muted`,
  `--interactive-accent`, ...). No hard-coded colours, so every theme and dark mode works.
- **Prefix every class with `hexcrawl-`**: classes are global across the app.

## Naming

| Surface          | Convention                 | Example                         |
| ---------------- | -------------------------- | ------------------------------- |
| **Files**        | **kebab-case**             | `vault-map.ts`, `render-map.ts` |
| Classes          | PascalCase                 | `HexView`                       |
| Functions + vars | camelCase                  | `neighbour`, `mapFolder`        |
| Constants        | UPPER_SNAKE                | `VIEW_TYPE`, `SIDES`            |
| CSS classes      | kebab-case, `hexcrawl-`    | `hexcrawl-flower`               |
| Frontmatter keys | lowercase, as in the vault | `layout`, `orientation`         |
| Command ids      | kebab-case                 | `open-hex-flower`               |

British spelling in identifiers, as in the vault format: `neighbour`, `colour`.

## Comments

Document **why**, not **what**. If removing a comment wouldn't confuse a future reader, don't write it.

Worth writing: inline rationale for surprising behaviour (ordering constraints, an Obsidian API quirk, a sentinel
default). Don't: restate the line below, add decorative section banners (that's a signal to split the file),
reference an MR/ticket/reviewer (git remembers), or leave commented-out code.

## Testing

Under `test/`, mirroring `src/`. Import vitest globals explicitly: `import { describe, expect, it } from 'vitest'`.

- **`grid.ts` gets the one real unit suite.** It is the load-bearing logic: neighbours, distance, flower membership,
  in both orientations and both parities. The pointy results match dungeoneering-v2's `hexcrawl-core` `hex-grid.ts`.
- `describe` per function, `it` per case.
- The rest is checked by hand in the vault (see the plan's Verification). Don't mock the Obsidian API to unit-test a
  view.

## Guard against overengineering

A standing reminder, because the temptation creeps in:

- **Don't add unused flexibility.** A setting nothing reads is just a setting to misconfigure. One realistic value →
  hard-code it. No settings tab until there is a setting.
- **Rule of three for extraction.** Two copies of a short helper is fine. By the third, weigh block size and drift
  risk.
- **Don't speculate-stub.** Ship the consumer and its dependency together.
- **Don't defensively validate impossible cases.** Guards belong at real boundaries — the user's notes and their
  frontmatter — not in internal handoffs. A bad note is skipped with a visible notice, never a crash of the view.
- **Don't leave half-finished abstractions.** A helper that covers two of three cases is a partial bug. Finish it or
  inline it.

A deliberate shortcut with a known ceiling gets a `ponytail:` comment naming the ceiling and the upgrade path:

```ts
// ponytail: the full map scrolls, no zoom. Add pinch-zoom if a 12×10 map is hard to use on the tablet.
```

When in doubt: write the simplest thing that satisfies the current callers.

## Reuse before you write

Before adding a helper, look a few files over, and check the Obsidian API: it already has `Menu`, `Notice`,
`setIcon`, `debounce`, `normalizePath`, `MarkdownRenderer` and the link resolver.
