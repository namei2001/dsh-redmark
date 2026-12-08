# dsh-redmark

> Bookmark key turns in a long conversation with custom notes, and jump back to
> them from a dedicated panel.
>
> A **Cordis web bundle** for [the agent runtime (DSH)](https://github.com/deepseek-ai/deepseek-harness) —
> not a standalone Python or web service.

[English](README.md) · [中文](README.zh-CN.md)

[![CI](https://github.com/namei2001/dsh-redmark/actions/workflows/ci.yml/badge.svg)](https://github.com/namei2001/dsh-redmark/actions)
![Version](https://img.shields.io/badge/version-4.4.2-blue)
![Node](https://img.shields.io/badge/node-%3E%3D18-green)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-DSH%20Web%20Bundle-orange)

## Table of contents

- [The problem it solves](#the-problem-it-solves)
- [Features](#features)
- [Install & enable](#install--enable)
- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [Jump-back & follow-tail guard: optimization history](#jump-back--follow-tail-guard-optimization-history)
- [Rendering & labels: optimization history](#rendering--labels-optimization-history)
- [Data & privacy](#data--privacy)
- [Diagnostics & troubleshooting](#diagnostics--troubleshooting)
- [Development commands](#development-commands)
- [FAQ](#faq)
- [Security](#security)
- [License](#license)

## The problem it solves

Once a conversation scrolls to hundreds or thousands of lines, finding an earlier
turn by hand is slow and makes you lose your place. dsh-redmark lets you:

1. Bookmark any assistant reply or text selection with a custom note;
2. Jump back to that turn from the sidebar panel, a right-side tab, or a header
   utility button;
3. Search within the current conversation with `Ctrl/Cmd+F`, using the same
   precise landing mechanism.

It also fixes a long-standing follow problem: **while a reply streams, the view
silently stops following the tail and slides back to your own last message**.
That comes from a layout coupling between DSH's scroll anchors and the bookmark
trigger — see the [optimization history](#jump-back--follow-tail-guard-optimization-history).

## Features

| Feature | Description |
| --- | --- |
| Turn bookmarks | Bookmark an assistant reply from its message toolbar (order 40); stores `turn` / `seq` / note |
| Text-range bookmarks | Highlight a selection via the CSS Custom Highlight API; stores quote, offsets, and prefix/suffix context; lands on the quoted passage, not the whole turn |
| Conversation and project labels | Each group on the all-sessions page names its conversation (title, else first-prompt preview, else a short id) and shows its project and bookmark time window; both are searchable and old rows are backfilled |
| Structure-preserving capture | The transcript's element tree is rebuilt as Markdown beside the flat quote (`rich`), so a selected heading, list and paragraph come back as a heading, a list and a paragraph instead of one run of text |
| Formatted passages | Quotes and notes render with structure — fenced code, ASCII diagrams, headings, lists, block quotes, tables, rules, inline code/bold/italics/links — instead of one flat run of text |
| Edit in place | Pencil button on every card; `Enter` wraps, `Cmd/Ctrl+Enter` saves, `Escape` cancels; only the note is writable |
| Dedicated panel | `sidebar.panellist` + main panel + right-side tab, multiple entry points |
| Precise jump-back | Session-scoped queries + DSH's own scroll anchors (Plan C) and TurnNavigator rail — never writes synthetic scroll events; handles huge / still-loading sessions |
| Find in conversation | `Ctrl/Cmd+F` capture-phase shortcut that never steals keystrokes from input fields; highlighted, step-wise navigation |
| Follow-tail guard | Repairs intentless pin drops under narrow conditions, respects deliberate reader scrolling, capped at 200 repairs |
| Best-effort persistence | `localStorage` as primary store; optional JSON mirror through the Host `/dsh-redmark` route |
| Structured diagnostics | Jump/guard metrics written to `dsh-redmark-trace.log`, capped at 1 MiB and overwritten in place |

## Install & enable

This repository is a local DSH Cordis bundle with zero npm dependencies. Key
`package.json` fields:

```json
{
  "name": "@local/dsh-redmark",
  "version": "4.4.2",
  "type": "module",
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "immediately": true,
      "inject": ["@deepseek-ai/dsh-client-ui-conversation"]
    }
  }
}
```

- `cordis.patch.yml` inserts `id: dsh-redmark` / `name: '@local/dsh-redmark'` into DSH.
- `immediately: true` injects the web client as soon as the conversation UI loads.
- `client.js` is loaded via `window.__ModuleLoader__.load({ id, factory })`; React
  and React-DOM are provided by the host.
- The Node `>=18` badge is advisory: `package.json` declares no `engines` field, CI
  runs Node 20, and the development machine verified on Node v24.21.0.

**Local development install (directory junction).** Place the repository in your
workspace, create a directory junction in the profile pointing at it, then reload
DSH — no copying needed. The shape is:

```text
<dsh-profile-dir>\node_modules\@local\dsh-redmark
  → <repo-dir>
```

Example values on a development machine (substitute your own):

```text
C:\Users\<you>\.dsh\profiles\desktop\node_modules\@local\dsh-redmark
  → D:\code\dsh-redmark
```

To recreate it on another machine (replace the placeholders with your actual
repository location; open PowerShell as Administrator):

```powershell
$repo = "<repo-dir>"          # e.g. D:\code\dsh-redmark
$link = "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\@local\dsh-redmark"
New-Item -ItemType Directory -Force (Split-Path $link)
cmd /c mklink /J "$link" "$repo"
```

Then reload the bundle in DSH (or restart DSH) for it to take effect.

## Quick start

1. **Bookmark**: hover an assistant message and click the bookmark action in its
   toolbar (or select text and use the selection menu), then enter a note and save.
   A note is capped at 8000 chars (`MAX_NOTE`); the per-session list is capped at
   500 (`MAX_LIST`), where the cap is applied on **read** — the list is truncated
   to 500 and traced as `store: list truncated to MAX_LIST=500`, not rejected on
   write. A captured selection keeps its line breaks and indentation, up to 3000
   characters (`MAX_QUOTE`).
2. **Edit**: each card has a pencil button left of the delete button. `Enter`
   wraps, `Cmd/Ctrl+Enter` saves, `Escape` cancels. Only the note is editable —
   a text bookmark's quote stays the read-only anchor the jump uses.
3. **Read**: quotes and notes render with structure. Everything lives inside the
   card itself, with no sub-panels and no per-block buttons. Code wraps with the
   text; a diagram keeps its alignment and scrolls sideways. Anything over
   `FOLD_LINES = 8` lines or `FOLD_CHARS = 420` characters collapses behind a
   **Show more** control.
4. **Open the panel**: use the header utility button, the panel list in the
   sidebar, or the `dsh-redmark` tab on the right side.
5. **Jump back**: click any bookmark. The engine reuses DSH's navigation rail and
   scroll anchors, pages in older history when needed, and lands precisely on
   the target turn.
6. **Find**: focus the transcript and press `Ctrl/Cmd+F` to open the find bar;
   matching turns are highlighted and navigable step by step.
7. **Export / recover**: the authoritative copy lives in browser `localStorage`;
   if the Host route is available it is also mirrored to
   `%USERPROFILE%\.dsh\dsh-redmark.json` (or `<DSH_HOME>`).

## Project structure

This is a **JS ESM DSH bundle**, so Python-specific template entries are adapted
to the DSH ecosystem (`pyproject.toml` → `package.json`,
`src/your_package/` → root-level `index.js` / `client.js`):

| Template entry | This project | Notes |
| --- | --- | --- |
| `.github/workflows/ci.yml` | ✅ `.github/workflows/ci.yml` | checkout@v4 + setup-node@20; runs structure check and tests |
| `docs/` | ✅ `docs/architecture.md`, `docs/usage.md` | Architecture (incl. jump-back) and usage/troubleshooting docs |
| `scripts/` | ✅ `scripts/check-bundle.js` | Zero-dependency manifest validator: files present, manifest correct, JS parseable |
| `src/your_package/` | ✅ `index.js` + `client.js` | Host half / Web half entry points (DSH bundle layout) |
| `tests/` | ✅ `test/bundle.test.js`, `test/README.md` | 20 `node:test` cases guarding the bundle's structural contract |
| `.env.example` | ✅ `.env.example` | Directory variables only (`DSH_HOME` etc.), **no secrets** |
| `.gitignore` | ✅ `.gitignore` | Ignores runtime JSON/logs, `.env`, `client.js.bak*` |
| `CHANGELOG.md` | ✅ `CHANGELOG.md` | Keep a Changelog + SemVer, records optimization rounds |
| `CONTRIBUTING.md` | ✅ `CONTRIBUTING.md` | Development, guard-modification rules, commit hygiene |
| `LICENSE` | ✅ `LICENSE` | MIT |
| `README.md` | ✅ this file | English entry point; `README.zh-CN.md` is the Chinese edition |
| `pyproject.toml` | ♻️ `package.json` | DSH bundle manifest (name/version/exports/files/dsh) |
| `Dockerfile` | ⭕ N/A | The plugin runs inside the DSH desktop process; no container |

Additional bundle runtime files: `cordis.patch.yml`, `icon.svg`,
`locale/en.json`, `locale/zh.json`.

The only differences from the Python template: the "source" lives at the repo
root (two entry points, Host and Web) per Cordis convention rather than under
`src/`, and there is no `Dockerfile` because the plugin is not deployed
standalone.

## Jump-back & follow-tail guard: optimization history

This is the core of the project's many tuning rounds. Diagnostic evidence lives
at `<DSH_HOME>/dsh-redmark-trace.log` (default `%USERPROFILE%\.dsh\`). The log is
capped at `TRACE_MAX_BYTES = 1 MiB` and is overwritten in place when it is
reached — **no history volumes are kept** — and each flush writes at most 200
lines of 400 characters. Save a copy yourself if you need a long-term baseline.

<details>
<summary>Problem 1 — the view silently stops following the tail (click to expand)</summary>

While a reply streams and `scrollHeight` grows, the layout change from mounting
the bookmark trigger is interpreted by DSH as "reader scrolled", so
`followingTail` is dropped and the view slides back to your last message.

- Measured: mounting the trigger as a slot box inside the scroll flow added
  32–96 px per mount, exceeding DSH's 24 px follow tolerance. Fix: mount the
  trigger as a flex item in the toolbar's **already-reserved 28 px row**, so it
  no longer grows the transcript.
- Guard: `startFollowGuard()` re-pins only when **all** narrow conditions hold —
  the anchor was on then off, no reader intent within 700 ms
  (`quiet = lastIntentAt === 0 || now - lastIntentAt > 700`), near the tail
  (`gap < 600`), cooldown elapsed (`cooldownUntil = now + 220`), and no jump in
  flight (`jumpInFlight === 0`).
  Deliberate reader scrolling (`intentless=false`) is never repaired.
- Deliberately avoided: no gap-based repair (an idle pinned view already has a
  ~240 px gap from the collapsed input area); no streaming requirement (the pin
  drop commonly appears 0.62 s after arm); a 200-repair cap, after which the
  guard stays pass-through until reload and traces
  `guard: repair cap reached (200), staying pass-through until reload`.

</details>

<details>
<summary>Problem 2 — cross-turn jumps were inaccurate / flickered (click to expand)</summary>

- `railTurnOf` now reads the **trailing number** of the rail item's
  `aria-label` — localized labels may contain another digit, and matching the
  whole label broke every cross-turn jump.
- The `TurnNavigator`'s `onNavigate(item)` is resolved through the React fiber
  and called directly; the rail is never clicked or scrolled (two writers caused
  flicker). `jumpViaRail` holds `jumpInFlight` for the whole request so a
  concurrent re-pin cannot cancel DSH's pending navigation.
- `jumpToTurn` prefers DSH's own scroll anchors (`save(null)` to return to the
  tail, `save(position)` to pin), falling back to the legacy pager only when no
  rail handle exists; it pages in up to `JUMP_MAX_PAGES = 240` pages when
  necessary, then bisects the scrollport with `JUMP_PROBES = 48` probes to land
  precisely. All queries are scoped to the target session
  (`[data-conversation-session="<id>"]`), so cross-session jumps no longer land
  in the wrong conversation.
- **Text bookmarks land on the passage, not the turn row.** The jump still pages
  the Turn into view but skips turn-row centring; `revealQuotedNode` then walks
  the scrollport to the quoted paragraph. A stored node's kind+step is used to
  disambiguate short quotes that also appear in reasoning nodes, and the reader's
  scroll anchor is snapshotted and restored around the walk.
- **Huge / still-loading sessions.** Mount waits use a 30 s wall-clock deadline
  (`scrollerDeadline = Date.now() + 30000`) and check the session snapshot's
  `openState` (the shell leaves the Chat flow unmounted while `loading`); a
  session still loading at the deadline gets a specific "still loading" toast.
  The passage walk is progress-bounded with a stall detector instead of a fixed
  screen cap. Paging and walking are alternated up to four rounds, and the
  success toast reflects the passage walk's result.

</details>

**Sample diagnostics** (from a real trace, showing the mechanism at work):

```
guard: arm growth=0 bm=4 spots=4,-715 rows=431 pinned=true   <- mount does not grow the view
guard drop: gap=300 intentless=true nearTail=true ...        <- intentless pin drop
guard: re-pin after intentless drop (gap=300 restore#1)      <- narrow-condition repair
reveal align ok=true turn=63 before=... after=...            <- correct jump alignment
```

See [docs/architecture.md](docs/architecture.md) for the full mechanism and
criteria.

## Rendering & labels: optimization history

The card face and the all-sessions page went through their own rounds. The loop is
always the same shape: a screenshot or a headless-Chrome measurement fixes the
symptom (how wide the card actually is, what the wash composites to, what the icon
looks like at 16 px), and the cause is then established from DOM structure and
style computation, the rendering rules for `::highlight()` and `<img>`, event
timing and trace fields. Each round below names the evidence it was decided on.

<details>
<summary>Round 1 — the note was unreadable (4.1.0)</summary>

The row editor reused `.dsh-bm-edit-input`, which had been styled for a one-line
field: transparent background, `border: none`, secondary label colour, 12 px. A
multi-line note therefore looked like a disabled paragraph.

- Replaced it with a real field: 12.5 px at 19 px line height, a visible field
  fill, `field-sizing: content` where the engine supports it, and a
  `scrollHeight` fallback capped at `min(45vh, 320px)`. No drag handle.
- Enter now inserts a newline and `Cmd/Ctrl+Enter` saves — the opposite of the
  earlier inline editor, because a note is prose, not a title.
- `MAX_NOTE` 2000 → 8000 on both halves, with a test asserting the two constants
  cannot drift apart.
- Removed `BookmarkView`, an editor that no slot referenced, rather than porting
  its quirks forward.

</details>

<details>
<summary>Round 2 — the card grew a stack of sub-panels (4.2.0 → 4.2.1)</summary>

The first structural renderer wrapped every code block and every ASCII diagram in
its own bordered panel with a per-block wrap/scroll toggle. Beside the reference
design it read as a control panel bolted onto a bookmark.

- Flattened to one surface: blocks render inline with no sub-border and no
  per-block control; only one **Show more / Show less** remains per card.
- Code wraps with the surrounding text. Diagrams are the single exception — they
  keep `white-space: pre` and scroll sideways, because folding box art to pane
  width shreds it.
- Fixed two defects found on the way: a `<blockquote>` reused the class that draws
  the outer quote's yellow rule (double rule), and a note was wrapped in a
  `<span>` carrying `overflow-wrap: anywhere`, which broke words mid-character.
- `Range.toString()` splits a diagram into a paragraph per blank line, so
  `parseBlocks` now absorbs a diagram's continuation sections into one block.

</details>

<details>
<summary>Round 3 — a heading and its list arrived as one paragraph (4.3.0)</summary>

Measured with headless Chrome: `Range.toString()` puts exactly one `\n` at a block
boundary, and a list marker lives in the element's semantics, not in any text
node. The capture layer, not the renderer, was at fault.

- `selectionRichText(range)` walks `range.cloneContents()` and rebuilds the
  element tree as Markdown — headings, nested lists with `start`, block quotes,
  pipe tables, fences — into a display-only `rich` field beside the flat quote.
- `quote` and the saved offsets stay the jump anchor; a truncated fence is closed
  so it cannot swallow the rest of the card; a passage that parses to plain text
  stays plain.

</details>

<details>
<summary>Round 4 — every conversation was a session id (4.4.0)</summary>

Group headers showed `session-2518`, because the title was being read from the
per-session snapshot, which carries transcript state only and never had one.

- Read the sessions list snapshot instead, and resolve the name as: shell title →
  working-directory basename → first-prompt preview → stored `sessionTitle` →
  short id. The id is the heading only when no name exists at all, so two untitled
  conversations stay distinguishable; otherwise it demotes to a quiet label.
- Bookmarks carry `sessionTitle` and `projectPath`, refreshed on every save (a
  conversation often gets its name a turn or two after its first bookmark).
- Group header became two lines — name above `project · time window` — and search
  covers the conversation name and the project as well as notes and quotes.
- Rows that predate the fields are backfilled once on load, writing only what is
  missing so the write cannot retrigger its own effect.

</details>

<details>
<summary>Round 5 — the card spent a column on its own buttons (4.4.1)</summary>

Measured in headless Chrome: the body's content box was `372px` inside a `468px`
card. The edit/delete pair had been a flex sibling of `.dsh-bm-line`, so it held
~60px for the card's entire height — which only showed up as a symptom, a
three-column table wrapping its last column.

- Made the card one full-width column and overlaid the buttons on the head row
  (`position: absolute; top: 7px; right: 11px`). Body content went
  `372px → 442px` and the passage table stopped wrapping.
- The gutter is reserved on the head row alone (`.dsh-bm-line > .dsh-bm-meta {
  padding-right: 60px }`), so a long session label ellipses rather than sliding
  under the buttons; the editing card keeps its buttons in flow because it needs
  that width for the note field.
- The same round fixed the mark in dark mode. The `.26` crimson that serves the
  light theme composites into a muted brown block over a dark card, and going
  heavier does not help: an opaque pale face reads as a sticker. The dark rule is a
  fluorescent green wash plus a paler green underline, with the glyphs left at the
  body colour: `rgba(74, 222, 128, .38)` fill,
  `rgba(134, 239, 172, .92)` underline, `color: inherit`. Sampled from the rendered
  pixels, the wash composites to `(49, 105, 71)` — `2.42:1` against the card, so it
  tints rather than replaces — the unrecoloured text reads `5.99:1` on it, the
  underline measures `4.61:1` on the wash and `11.18:1` against the card, and a code
  chip keeps `1.48:1` against the wash, so it still reads as a chip instead of
  dissolving into the passage. The light wash is untouched byte for byte
  (`(248,210,208)`, `11.37:1`), so the themes no longer share a hue.
- The rule stays literal, because `::highlight()` does not resolve `var()` against
  the originating element here — a token would paint nothing. Only the underline
  colour is restated: its style, `1px` thickness and `2px` offset come from the
  light rule, so the two cannot drift apart. On its own the green wash carries the
  mark, and `color: inherit` is stated explicitly so the label cannot pick up a
  light-theme text colour if one is ever added to the shared rule. The fill itself
  is one declaration from being removed: with `background-color: transparent` the
  underline still measures `11.18:1` against the card.

</details>

<details>
<summary>Round 6 — the icon disappeared at row size (4.4.2)</summary>

The mark was a `1.6`-unit outline filled with `currentColor`. Plugin Manager
renders a plugin icon through an `<img>`, where `currentColor` has no inherited
value to resolve against and falls back to black rather than the accent, and a
hairline silhouette lost its tail notch once it was drawn at 16px.

- Redrawn as a solid coral bookmark (`#F43B30`) with the locator ring punched out as
  two `evenodd` subpaths: the band is filled white on purpose, while the eye in the
  middle is genuinely unpainted, so the tile shows through the centre in either
  theme instead of a white puck being glued onto the page.
- Drawn at the documented `36×36` and stops at the artwork: no background
  rectangle, no radius, no shadow — the tile around the icon belongs to the panel,
  and drawing one here would have produced a square inside a rounded tile.
- `419` bytes, no `var()`, `<style>`, `<text>` or animation, so it decodes as a
  standalone image; saved as UTF-8 without a BOM so the first byte is the `<` of the
  root element.

</details>

See [CHANGELOG.md](CHANGELOG.md) for the per-version record and
[docs/architecture.md](docs/architecture.md) for the mechanisms.

## Data & privacy

| Data | Location | Nature |
| --- | --- | --- |
| Bookmark store (authoritative) | browser `localStorage` key `dsh.dsh-redmark.<sessionId>` | Per-session, authoritative |
| Durability mirror | `<DSH_HOME>\dsh-redmark.json` (default `%USERPROFILE%\.dsh\`) | Best-effort, 16 MiB cap; works even if the route is unavailable |
| Diagnostic log | `<DSH_HOME>\dsh-redmark-trace.log` | Structural metrics only, 1 MiB cap, overwritten in place |
| Recovery backups | `dsh-redmark.json.erased-<ts>`, `dsh-redmark.json.corrupt-<ts>` | Kept before an erase / renamed on a parse failure — JSON store only |

- The plugin **reads no API keys** and sends data only to its own same-origin
  `/dsh-redmark` route.
- The Host endpoint is strictly best-effort: if `webServer` is unavailable at
  apply time, it logs `dsh-redmark: webServer unavailable, durability mirror
  disabled` and keeps working from `localStorage`.
- Writes use a temporary file + `rename` for atomic persistence; a parse
  failure renames the file to `dsh-redmark.json.corrupt-<ts>` rather than silently
  clearing it.
- Clearing one conversation copies the previous list to
  `dsh-redmark.json.erased-<ts>` before writing, when that list was not empty.

## Diagnostics & troubleshooting

View recent log lines (copy-paste ready):

```powershell
Get-Content "$env:USERPROFILE\.dsh\dsh-redmark-trace.log" -Tail 120
```

| Symptom | Key trace fields | Action |
| --- | --- | --- |
| Inaccurate jump | `reveal align ok=false` / `no-landing` | Check that a rail handle exists and the session was not switched |
| Sliding back again | `intentless=false` in `guard drop` | A deliberate reader scroll — the guard correctly stands down; no action needed |
| Repeated re-pinning | `guard: repair cap reached (200)` | Intervention already stopped automatically; reload DSH to reset |
| "Still loading" toast | `openState=loading` in `jump: root gate` | The huge session is not open yet; wait for it to finish loading and click again |
| "Quoted passage not loaded" | `jump: quote centred ok=false` | The walk was bounded; scroll a little into that Turn so the passage paints, or click again to page more history |
| Mirror not working | No route in log / `durable=false` | Only affects cross-browser recovery; `localStorage` still works |
| Bookmark count quietly shrank | `store: list truncated to MAX_LIST=500` | That session exceeded 500 entries; the cap applies on read — delete stale bookmarks |

See [docs/usage.md](docs/usage.md), "Reading the diagnostic trace", for details.

## Development commands

Node may not be on `PATH` in the DSH environment; use the bundled Node (verified on
v24.21.0). Substitute `<node-exe>` and `<repo-dir>` for your own paths and the
commands run as-is:

```powershell
$node = "<node-exe>"     # e.g. C:\Users\<you>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe
$proj = "<repo-dir>"     # e.g. D:\code\dsh-redmark

& $node --check "$proj\client.js"
& $node --check "$proj\index.js"
& $node "$proj\scripts\check-bundle.js"
& $node --test --experimental-test-isolation=none "$proj\test\bundle.test.js"
```

Expected output:

```
Bundle check OK: @local/dsh-redmark@4.4.2
ℹ tests 20
ℹ suites 0
ℹ pass 20
ℹ fail 0
```

> `--experimental-test-isolation=none` is only needed inside the DSH sandbox,
> where the default test-isolation subprocess spawn is rejected with
> `Error: spawn EPERM`. Plain CI (`node --test test/*.test.js`) does not need it.

CI (GitHub Actions, Node 20) runs `scripts/check-bundle.js` and
`node --test test/*.test.js` on every push and pull request.

## FAQ

<details>
<summary>Why no pyproject.toml / src/ / Dockerfile?</summary>

This is a DSH Cordis **JS bundle**, not a Python service. The equivalents are
`package.json` and root-level `index.js` / `client.js`; the plugin runs inside
the DSH desktop process and needs no container.

</details>

<details>
<summary>Jumping into a very large session fails with "still loading" / the quote is not shown</summary>

The shell leaves the Chat flow unmounted until the session finishes loading
(`openState === 'open'`). dsh-redmark waits up to 30 s for that state; if the
session is still loading at the deadline it shows a dedicated toast — wait a
moment and click the bookmark again. Text bookmarks use a progress-bounded
passage walk (plus up to four paging rounds), so a passage deep inside a huge
Turn is reached in one click in most cases; if the toast says the quote is not
loaded yet, scroll a little into that Turn so the passage paints, then click
again.

</details>

<details>
<summary>Will deleting the trace log lose bookmarks?</summary>

No. Bookmarks live in `localStorage` (plus the optional JSON mirror); the log
is for diagnostics only.

</details>

<details>
<summary>Will bookmarks survive a browser switch?</summary>

`localStorage` does not cross browsers. If the Host route is available the
JSON mirror can help recover them — do not treat the JSON as the only copy.

</details>

## Security

- `.env.example` contains directory variables only; never put secrets in it.
- The route verifies same-origin: `sec-fetch-site` must be `same-origin` or
  `none`, and the `origin` host is compared too.
- Records are sanitized server-side with length caps on notes, quotes, rich text,
  the project path and the session id; the request body is capped at 4 MiB and the
  mirror file at 16 MiB.
- Diagnostics swallow all failures and never interrupt functionality; the log
  contains no conversation text or secrets.
- Do not commit `dsh-redmark.json`, trace logs, `.env`, or `client.js.bak*`
  (covered by `.gitignore`).

## License

MIT — see [LICENSE](LICENSE).
