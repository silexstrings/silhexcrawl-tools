---
name: review
description: How we do code reviews in this repo. Use when reviewing a diff, branch, or MR — or when the user says "review this", "how do I review", or invokes /review.
user-invocable: true
allowed-tools:
  - Read
  - Grep
  - Glob
  - Bash(git *)
---

# /review — code review

The generic review mechanics already live in other skills — don't reinvent them:

- **`/code-review`** — correctness bugs + reuse/simplification/efficiency on the current diff.
  Effort levels: `low`/`medium` (fewer, high-confidence), `high`→`max` (broader, may be uncertain).
  `--fix` applies findings to the working tree.
- **`/simplify`** — quality-only pass (reuse/simplification/efficiency), no bug hunting.
- **`/ponytail-review`** — dedicated over-engineering pass. Names what to _delete_.

This skill is the wrapper: what to review it against, and the local gotchas.

## Step 1 — scope the diff

Default: **uncommitted changes if there are any, otherwise the whole branch.**

```bash
git status --porcelain              # non-empty → review the working tree
git diff HEAD                       # ... this (tracked); add untracked files by hand
git diff $(git merge-base origin/main HEAD)..HEAD   # otherwise the branch
```

Say which of the two you picked before reviewing. The user can always override ("review the branch
anyway", a commit range, a path).

## Step 2 — state the intent, then review against it

**Before any findings, write 2-4 lines: what this change is trying to do and why.** Everything after
is judged against that intent — a correct-looking diff that doesn't serve it is the finding worth
having.

Where to get it, in order:

1. **`docs/plans/PLAN_hexcrawl_navigator.md`** — how the plugin works and what's still to do. Find the
   section the diff touches. Its decisions (no React, ids stay CCRR, a flower is a clipped grid, read
   through `metadataCache`, rolling is Dice Roller's job) are settled arguments (see below).
2. **The branch name + commit subjects** — thin, but they name the feature.
3. **Derive it from the code.** What did the diff make possible that wasn't before? What did it stop
   from happening? State it as intent, and say you inferred it.

If the diff does more than the intent covers — a drive-by refactor, an unrelated fix, or **work
pulled forward from a later step** — name the extra scope as its own bullet rather than folding it in.

## Step 3 — run the review

1. Run `/code-review` at an effort level matched to the change — grid maths (neighbours, distance,
   orientation) or anything that writes to the vault → `high`+.
2. Call out the viewpoints below explicitly — `/code-review` won't reliably surface all of them.
3. Report findings: severity, `file:line`, one line each. Correctness first, nits last (or dropped).
   Add one bullet on **intent fit**: does the change actually achieve what step 2 stated?

## Always call these out explicitly

These are the ones that get missed. Check every review, even when nothing flags:

- **Over-engineering** — speculative abstractions, one-off interfaces/factories, dead flexibility,
  reinvented stdlib or Obsidian API, a new dependency for what a few lines cover. Run
  **`/ponytail-review`**. Name what to _delete_. A runtime dependency at all is a finding unless the
  plan names it.
- **`STYLE.md`** — hold the diff to this repo's own conventions, not a generic standard. The ones
  that get violated: named exports only (the plugin class is the one default), `import type` for
  type-only imports, `obsidian` imported into `grid.ts`, CSS classes without the `hexcrawl-` prefix,
  inline styles for anything but vault colours.
- **Excessive comments** — default to _deleting_, not keeping. The bar is "absolutely necessary,"
  not "explains why" — a _why_ comment still has to earn its place. See the rules below.
- **File and function size** — `STYLE.md` sets a ~300-line soft cap per file, ~40 lines per function. Crossing either is
  a prompt to split, not a hard error; call out the file and suggest a split point.

## Don't re-litigate settled decisions

The plan's decisions are arguments already had. No React, no shared code with `hexcrawl-core`, CCRR ids
on flower maps, the encounter check left to the play tool, no zoom on the full map — none of these are
findings. A `ponytail:` comment marks a deliberate shortcut with a known ceiling; the finding is only
ever "the ceiling named in this comment has been reached", never "this is a shortcut".

Do flag a shortcut that has **silently spread**: a second copy of the "most specific table wins" rule,
a second place that works out a hex's map folder.

## Comment rules (strict)

Default position: **delete the comment.** Make it survive a challenge, don't make it justify deletion.
When you flag comments, apply these:

- **Cut anything the code or types already say.** The TS signature is the contract — don't restate it
  in prose. Purpose/identity of a file, function, or field → covered by its name. Restating,
  narrating, or summarizing the next line is always a cut.
- **A _why_ comment is not automatically safe.** It earns its place only if it names a _specific,
  non-obvious_ risk the code cannot show — and only if it actually states that risk. If the comment as
  written doesn't capture the subtlety, cut it or rewrite it, don't leave it half-done.
- **The footgun test.** Genuine keepers guard against a change a reasonable dev would make: deleting
  a redundant-_looking_ line, "simplifying" a guard that turns out to be load-bearing. If you can't
  name the wrong move the comment prevents, it's not a footgun guard.
- **Match neighbours.** Section labels should be as terse as the ones around them — mismatched
  verbosity is itself a smell.
- **Prefer the tightest form.** A needed guard is usually one inline clause on the exact line it
  protects, not a multi-line block above the function.
- **One canonical home per fact.** A non-obvious fact earns _one_ comment, at the site that owns the
  behaviour. Every other place that repeats it is a cut, even when each copy is individually
  well-written. When two sites tie, the home is where the wrong move would actually be made.
- **Be firm, and edit — don't just flag.** When asked to trim comments, do the cuts: delete pure
  restatement outright, and shrink a keeper to its footgun. Test comments get no extra latitude: a
  note that restates the `it(...)` name or the test data is a cut.

## Repo-specific notes

**Toolchain**

- **Node 22**, the same as dungeoneering-v2. The gate is `yarn lint && yarn typecheck && yarn test`.
  Prettier is **no semicolons, 120 columns, `trailingComma: es5`**.
- `docs/` is in `.prettierignore`: Prettier reflows the plan's tables. A diff that reformats the plan
  is noise — flag it.

**Mobile is a hard requirement** (`isDesktopOnly: false`)

- **No Node or Electron**: an import of `fs`, `path`, `child_process`, `electron` or `require(...)`
  breaks the Android app. Grep for them on every diff. Use `normalizePath` and the `Vault` API.
- **Nothing depends on hover.** Hover-only information needs the long-press (`contextmenu`) route too.
  Tap targets stay at least 64 px in the sidebar flower.
- Prefer `Platform` checks over user-agent sniffing, and only when behaviour must differ.

**Obsidian review guidelines** (they block a community-store submission)

- **No `innerHTML`/`outerHTML`/`insertAdjacentHTML`**: use `createEl`, `createSvg`, `setText`.
- **Every listener goes through `registerEvent`/`registerDomEvent`/`register`**, so `onunload`
  cleans up. A bare `metadataCache.on(...)` or `addEventListener` on `window`/`document` is a leak.
- **No default hotkeys** on commands. **No hard-coded colours** in `styles.css`: use Obsidian's CSS
  variables. A terrain's or path type's own `colour` from the vault is fine.
- Don't detach leaves of the plugin's view type in `onunload`.

**The vault is the user's data**

- **The plugin only ever creates a missing `hexes/<id>.md`.** Any other vault write (`modify`,
  `process`, `processFrontMatter`, `rename`, `delete`) not in the plan is a finding. Creating a note
  must never overwrite one that already exists.
- **Read through `metadataCache`**, and resolve links with `getFirstLinkpathDest` against the source
  note. A second frontmatter parser or a hand-rolled link resolver is a finding.
- **Haran megye must keep working unchanged**: the defaults are classic, pointy, and the existing keys.
  A change that needs the existing notes edited is a format change. It belongs in the plan first.

**Grid maths**

- Every change to `grid.ts` keeps `grid.test.ts` covering **both orientations and both parities**
  (odd/even rows for pointy, odd/even columns for flat). The pointy result must match
  `dungeoneering-v2/packages/hexcrawl-core/src/hex-grid.ts` exactly, so the two tools agree on a map.
