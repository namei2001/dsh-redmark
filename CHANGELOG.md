# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## How this project was built

Each release below closes one reported problem, and the entry describes the
mechanism that turned out to be responsible rather than announcing an
"improvement". That shape is deliberate: a bookmark extension's hard part is not
the list, it is landing the reader back on the exact paragraph in a conversation
that may hold hundreds of thousands of lines. Several jump mechanisms were
replaced after a measurement disproved the one before it, and the dead ends are
kept in the record so they are not re-attempted.

The arcs, in order:

| Arc | Rounds | What kept going wrong |
| --- | --- | --- |
| Landing on the tail, not on the wrong turn | 1.0 – 3.0 | the view slid back to the previous message; a jump flickered and never landed; a jump that worked once failed the next time |
| Making the jump land on the passage, in huge sessions | 4.0.2 – 4.0.9 | the jump stopped on a different paragraph; a fix made it worse than before; reaching one bookmark took ten clicks |
| Making a captured passage readable | 4.1.0 – 4.3.0 | the note was clipped; the card was split into framed sub-blocks and then squeezed into one paragraph |
| Saying which conversation and repository a bookmark belongs to | 4.4.0 | the group header was only a session id |
| Letting a card use the width it already had | 4.4.1 | the row buttons held a column of the card body hostage, and the crimson mark composited into a muted brown block |
| A mark a reader can find at row size | 4.4.2 | the plugin icon was a hairline outline that vanished into the tile at 16px |

The root cause of the fourth arc is worth stating plainly, because it is the kind
of thing that only surfaces when a report is taken at face value: the title was
read from the per-session snapshot, which carries transcript state and never had a
title, so every group header fell back to an id. No amount of rendering work would
have fixed it.

## [4.4.2] - 2026-12-08

### Changed
- `icon.svg` is now a solid coral bookmark with a punched-out locator ring instead
  of a 1.6-unit outline on `currentColor`. Plugin Manager renders the icon through
  an `<img>`, so `currentColor` resolved to black rather than the accent, and a
  hairline silhouette lost its tail notch at row size. The new mark is drawn at the
  documented `36×36` size and stops at the artwork: the tile, its background and
  its radius belong to the panel, which is why the file carries no `<rect>`. The
  ring band is drawn with two `evenodd` subpaths, so the eye in the middle is
  genuinely unpainted instead of a white puck glued onto a red page; the band
  itself stays white on purpose, because that is what keeps the mark legible at
  16px. The file is 419 bytes and declares no `var()`,
  `<style>`, `<text>` or animation, so it decodes as a standalone image.
- The file is UTF-8 without a BOM. Its first byte is the `<` of the root element,
  so a decoder does not see three stray bytes ahead of the XML declaration.

## [4.4.1] - 2026-12-08

### Fixed
- A bookmark card no longer narrows its own body. The edit and delete buttons were
  a flex sibling of `.dsh-bm-line`, so they reserved a ~60px column down the card's
  full height and the passage beneath them was laid out in a box narrower than the
  card: a three-column table (`name / size / where`) wrapped or clipped its last
  column, and the "why this layout" note was wrapped short of the card edge. The
  card is now one full-width column and the buttons are overlaid on the head row's
  right edge, which reserves that gutter for the metadata line only — so the head
  row ellipses a long session label instead of running under the buttons, and
  everything below it spans the card's whole content width.
- The editing card keeps its buttons in flow rather than overlaying them, because
  it needs the width for the note field and reserving the gutter there would only
  shorten its own metadata row.
- A marked passage is readable in dark mode. The `.26` crimson that serves the
  light theme composites into a muted brown block over a dark card, and going
  heavier only trades that for a different failure: an opaque pale face reads as a
  sticker. The dark rule is instead a fluorescent green wash plus a paler green
  underline, with the glyphs left at the body colour:
  `background-color: rgba(74, 222, 128, .38)`,
  `text-decoration-color: rgba(134, 239, 172, .92)`, `color: inherit`. Only the
  underline colour is restated — its style, `1px` thickness and `2px` offset come
  from the light rule above, so the two rules cannot drift apart. Sampled from the
  rendered pixels, the wash composites to `(49, 105, 71)` — `2.42:1` against the
  card, so it tints the surface instead of replacing it — the unrecoloured text
  still reads `5.99:1` on it, the underline measures `4.61:1` on the wash and
  `11.18:1` against the card, and an inline-code chip keeps `1.48:1` against the
  wash, so a code chip inside a passage still reads as a chip rather than being
  swallowed by the fill. The light wash is unchanged byte for byte and still
  measures `(248, 210, 208)` at `11.37:1`, so the two themes no longer share a hue.

### Compatibility
- The dark highlight is a second literal rule rather than a themed custom
  property: `::highlight()` does not resolve `var()` against the originating
  element here, so a token would have painted nothing.
- `color: inherit` is stated explicitly rather than omitted. On its own the green
  wash carries the mark, and the declaration keeps the label from picking up a
  light-theme text colour if one is ever added to the shared rule — the passage has
  to stay exactly as legible as unmarked body copy.
- The wash is one declaration from being removable: with
  `background-color: transparent` the underline still measures `11.18:1` against the
  card, so the fill can be dropped without losing the mark.

## [4.4.0] - 2026-12-04

### Added
- Bookmarks record `sessionTitle` and `projectPath`. A turn bookmark now stamps
  both when it is saved, and the selection picker refreshes them on every save
  (a conversation often gets its name a turn or two after the first bookmark, and
  a row written before that kept the placeholder forever).
- The all-sessions page shows, for each conversation: its real title, its project
  (last path segment, full path as the tooltip) and the window its bookmarks were
  collected in — one date plus both clock times when they share a day, two dates
  otherwise.
- The search box now matches the conversation name and the project as well as the
  note, the quote and the turn number.

### Changed
- `resolveSessionTitle` reads the sessions list snapshot instead of the
  per-session snapshot. `session.getSnapshot()` carries transcript state only and
  never had a title, which is why group headers degraded to session ids.
- Title resolution order: the shell's title, its working-directory basename, the
  preview of the conversation's first prompt, then the stored `sessionTitle`, and
  only then the short id — which now renders as a quiet secondary label rather
  than the group heading.
- The group header stacks the title above its project and time window, so a long
  title no longer fights the project name for width.

### Fixed
- Group headings and the per-row session label could keep showing `session-xxxx`
  even after the shell had learned the conversation's name.

### Compatibility
- `sessionTitle` and `projectPath` are display-only. Old rows simply have no
  `projectPath`; loading the page backfills both from the live sessions list once,
  writing only fields that are missing, so the effect settles instead of
  re-triggering through its own write notification.
- Projection values for a conversation the page has not opened are requested at
  most once per session. Failure leaves the weaker label in place.

## [4.3.0] - 2026-12-03

### Added
- A saved passage now keeps the shape it was picked in. `selectionRichText(range)`
  walks `range.cloneContents()` and rebuilds the transcript's element tree as
  Markdown — headings, bullet and ordered lists (including nesting and the `start`
  attribute), block quotes, pipe tables, fenced blocks and inline emphasis — and
  stores it beside the flat quote as `rich` (≤3000 chars, capped identically on
  both halves).
- `passageText(bm)` is the single resolver the editor and the card both call: it
  returns `rich` when present and falls back to `quote` otherwise, so a bookmark
  saved before this release, or one whose mirror copy lost the field, renders
  exactly as it did.

### Fixed
- A selected heading with a list under it used to reach the card as one flat run
  of text. The capture only ever had `Range.toString()`, and a browser emits a
  single newline between blocks while dropping every `#`, `- ` and `1. ` marker —
  the element tree held the structure and it was being thrown away. The card now
  receives real block boundaries and renders a heading as a heading, each list as
  its own list, and each paragraph as its own paragraph.
- A wrapped list item started its continuation line under the marker instead of
  under the item text. Nested lists also ran into their parent item.
- Truncating a captured passage at the cap could cut a code fence in half and
  leave the closing marker off; the capture now counts fences and closes an odd
  one.

### Compatibility
- The anchor contract is unchanged: `quote`, `start`, `end`, `prefix`, `suffix`
  and `nodeKey` are written exactly as before and remain what the jump resolves
  against. `rich` is display-only and never consulted while locating a passage.

## [4.2.1] - 2026-12-03

### Changed
- A bookmark card is one surface again. The 4.2.0 renderer wrapped every code
  and diagram block in its own bordered, rounded sub-card with a wrap/scroll
  toggle in the corner, which turned a single bookmark into a stack of panels.
  Blocks now render flat: monospace, inheriting the card's own padding and
  colour, with no frame, no fill and no per-block control.
- Code blocks wrap with the prose around them (`white-space: pre-wrap`,
  `overflow-wrap: break-word`). A `pre` never becomes a scroll box, so nothing
  is clipped off the right edge of the narrow side pane.
- An ASCII diagram is the one exception: folding box art to pane width breaks
  the boxes apart and it stops reading as a chart, so it keeps its line breaks
  and scrolls sideways. It still carries no frame or fill, and its scroll region
  is marked `data-bm-noclick` so a scrollbar drag cannot open the bookmark.
- A long passage keeps folding behind a single "expand" control at the end of the
  card. That is the only control left inside a card body.

### Fixed
- A `>` block quote rendered with the same class as the wrapper that draws the
  yellow quote rule, so two rules stacked on top of each other. Block quotes now
  use `dsh-bm-fmt-bq` with a quiet hairline of their own.
- A note was wrapped in an inline `span` carrying `overflow-wrap: anywhere`,
  which broke words mid-token and nested the block renderer's `div` inside an
  inline element. Notes now render through `FormattedText` directly.
- `parseBlocks` split one flow chart into several diagram blocks at its blank
  lines, leaving gaps between the pieces. A diagram now absorbs the label and
  connector sections that continue it, so it renders as a single block.

### Removed
- The `fmt.wrap` / `fmt.scroll` locale strings, which only the deleted per-block
  toggle used.

## [4.2.0] - 2026-12-03

### Added
- Quoted passages and notes are rendered with structure instead of as one flat
  run of text. A dependency-free formatter splits a passage into fenced code,
  ASCII diagrams, headings, lists, block quotes, pipe tables and rules, and
  resolves inline code, bold, italics, `[label](https://…)` links and bare
  `http(s)://` URLs.
- Fenced code and diagram blocks render in a `pre` that scrolls horizontally by
  default, so a narrow side pane cannot shred an aligned diagram into pieces.
  Each block carries its own wrap/scroll toggle in its top-right corner.
- A passage or note longer than 8 lines or 420 characters collapses behind an
  expand control with a fade at the clip edge.
- A saved selection keeps its shape: newlines, indentation and paragraph breaks
  survive into the bookmark. The old capture flattened every run of whitespace
  into a single space, which made a captured code block unreadable.

### Changed
- The quoted-passage cap is `3000` characters (was `600`) in both halves. The
  old cap cut fenced blocks in half and left an orphan ``` that rendered as a
  stray line.
- The card body is a focusable `div` with `role="button"` and `tabIndex=0`
  instead of a `button`. A button cannot contain the links, tables and toggles
  the formatter now produces, and nesting interactive content inside a button
  is invalid. `Enter` and `Space` still open the bookmark.
- Clicking inside the card no longer jumps when the user has a live text
  selection, or when the click lands on a link, a code scroller or a toggle.
  Those elements stop the event instead of relying on the card to guess.

### Fixed
- `locateQuoteByText` picked its needle from the first line of the quote. With
  formatting preserved that line could be a fence marker or blank, so it now
  takes the first line carrying actual text and skips fence lines.

## [4.1.0] - 2026-12-03

### Added
- Existing bookmarks can be edited in place. Every card in the right-pane tab and
  on the "All bookmarks" page now carries a pencil button left of the delete
  button; clicking it turns that card into an editor with the note prefilled, a
  highlighted border, and Save / Cancel buttons.
- Editing only ever writes `note`. A text bookmark's `quote`, `nodeKey`, `start`
  and `end` are the anchors the jump resolves against (`quoteRange`,
  `paintHighlights`, `centrePassage`), so the quoted passage is shown read-only
  while the note is edited and is never rewritten.

### Changed
- The row editor is a readable prose field instead of a faint single line:
  `12.5px` text on the normal line height in the normal label colour, with the
  field styling of the popover. It wraps and grows with its content
  (`field-sizing: content` where the engine has it, a `scrollHeight` pass
  otherwise) up to `min(45vh, 320px)`, and has no manual resize handle.
- `Enter` now inserts a newline and `Cmd/Ctrl+Enter` saves; `Escape` cancels.
  The old editor committed on bare `Enter`, which made a multi-line note
  impossible.
- The note cap is `8000` characters (was `2000`) in both halves. A note that
  hits the cap is clipped, never rejected, and the in-memory copy keeps it for
  the page run when the `localStorage` quota refuses the write.

### Removed
- `BookmarkView`, the list view that stopped being reachable when bookmarks
  moved to the left panel and the right rail. Its inline editor was the starting
  point for the one now on the card. The CSS that only it used went with it.

### Fixed
- `Escape` in a note editor also closed the in-conversation find bar, because
  the window-level handler is registered in the capture phase and cannot be
  stopped from the field. The handler now skips editable targets, so the
  editor's own `Escape` cancels the edit and the bar keeps its own shortcut.

## [4.0.9] - 2026-11-25

### Fixed
- A text bookmark in a long conversation needed about ten clicks to reach its
  passage. The walk that centres the quoted paragraph was capped at twelve
  one-screen steps, so each click advanced exactly twelve screens
  (`scrollTop` 96401 → 84493 → … → 13045 in the trace) and a passage a hundred
  screens up never came into view. The cap is gone: `centrePassage()` now walks
  while it keeps making progress, bounded by wall-clock time and by a stall
  detector (eight steps with no movement means the scrollport is clamped, not
  slow).
- The success toast lied. `jumpToTurn()` reported success as soon as the Turn's
  row was in the DOM, and the passage pass ran afterwards, so the toast said
  "already jumped to that Turn" while the quoted paragraph was still far below.
  The passage walk now owns the verdict: a failed walk downgrades the toast to
  the "the quoted part is not loaded yet" message.
- Paging and walking are alternated up to four times instead of tried once. A
  single Turn of a huge transcript is itself dozens of screens tall, and its
  earlier sub-rows only exist after history has been paged that far, so when the
  passage is still missing after a walk DSH's own navigation
  (`navigateToTurn` → `loadThrough(seq)`) is asked to page through that Turn
  again.

## [4.0.8] - 2026-11-25

### Fixed
- Every jump failed with `[no-scroller]` because the session-scope lookup never
  worked. `sessionRoot()` concatenated the attribute name and its value
  OUTSIDE the brackets — `[data-conversation-session]` + `="<id>"` — building an
  invalid selector; `querySelector` threw, the surrounding `catch` swallowed the
  error, and the function returned `null` for every session, including the one
  already on screen. Since 4.0.5 made that `null` authoritative instead of
  falling back to `document`, the failure became total: the jump refused to run
  against any conversation. The selector is now built as
  `[data-conversation-session="<id>"]`.
- The `sessions` service is declared in the client `inject` list. Without it the
  session snapshot (and therefore `openState`) was never readable, which is why
  the 4.0.7 wait logged `openState=unavailable`.

## [4.0.7] - 2026-11-25

### Fixed
- Jumping into a very large session no longer errors with a bare `[no-scroller]`
  while the transcript is still loading. The shell keeps the Chat flow unmounted
  until the session reaches `openState === 'open'` (it shows a settling
  placeholder the whole time it is `loading`), so the jump's mount waits now
  read the session snapshot's `openState` and wait up to 30s for `open`, rather
  than only polling for the `[data-chat-flow]` node. When the session is still
  `loading` at the deadline, the toast explains it is still loading instead of
  reporting a generic failure.

## [4.0.6] - 2026-11-25

### Fixed
- Jumping into a very large session no longer fails with `[no-scroller]`. The
  Chat-flow wait was a 180-frame (≈3s) budget, which a 7.8M-token session blew
  past while mounting, so the jump gave up before the conversation existed in
  the DOM. The mount waits (`jumpToTurn`, `jumpInPlace`) now use a 15-second
  wall-clock deadline, and the quoted-passage wait in `revealQuotedNode` is
  extended to 8s / 240 frames to outlast a hard-virtualised mount.

## [4.0.5] - 2026-11-25

### Fixed
- Cross-session jumps no longer land on the wrong conversation. `sessionRoot`
  used to fall back to `document` when the named session was not mounted yet,
  which made every scoped query (`q`/`qa`/`findScroller`) resolve against the
  FIRST Chat flow in the page — the previously open conversation. It now returns
  `null` so the jump waits for the real session to mount.
- Jumping to a bookmark from the all-bookmarks page now clears the main panel
  back to the Conversation before opening the target session, so the Chat flow is
  actually mounted to switch into (previously `openSession` had nothing visible
  to replace and the jump re-ran against a stale/absent session, needing several
  clicks).
- Text-bookmark centring no longer gets undone on the first click while the reply
  is still streaming. `revealQuotedNode` and the by-text fallback now break the
  tail pin right before centring the passage and snapshot/restore the reading
  anchor, matching the find path, instead of fighting DSH's `followTail()`.

## [4.0.4] - 2026-11-25

### Fixed
- Text bookmarks no longer land on the wrong paragraph when the stored node key
  has drifted. A stored key like `14:assistant-step68:76` keeps its kind+step
  (`assistant-step68`) even after a re-render mints a new suffix, so the text
  fallback (`findQuoteInTurn` / `locateQuoteByText`) now resolves that stable
  segment and tries the same step's node first. A short quote that also appears
  in a turn's reasoning/process node no longer settles there first.

## [4.0.3] - 2026-11-25

### Fixed
- Text bookmarks no longer jump twice. A text (selection) bookmark used to land
  on the whole turn row first and then re-centre on the saved passage, which
  read as "jump to the message, then to the content". For text bookmarks the
  jump now pages/rails to get the turn mounted but skips the turn-row centring,
  and `revealQuotedNode` centres the passage directly (removed the redundant
  "centre the host row" step that ran before centring the quote).

## [4.0.2] - 2026-11-25

### Fixed
- Light theme no longer reads as blank paper. DSH paints `--dsw-alias-bg-base`,
  `bg-layer-1` and `bg-layer-2` with the same white in the light theme, so cards
  separated only by a 4% hairline disappeared against the page. Surfaces now come
  from a `--bm-*` bridge: a sunken `bg-module-platform` canvas behind grouped
  containers, white cards with a `border-l2` hairline and the house
  `--dsw-shadow-lv1` lift, and `bg-module-platform` fields for inputs and selects.
- Hover fills no longer vanish in the light theme. Rules that used
  `--dsw-alias-bg-layer-2` (white there) now use `--bm-hover-bg` / `--bm-item-hover-bg`.
- The note popover keeps its frosted look in both themes: light mixes
  `bg-overlay` at 88% with a white gradient and `blur(10px)`, dark keeps the
  original 50% mix and `blur(4px)`.

### Changed
- The dark theme is untouched by the surface bridge: every `--bm-*` token falls
  back to the previous value, so only the light theme changed appearance
  (verified by pixel diff: dark 0.055% changed, light 10.8% changed).

## [4.0.1] - 2026-11-25

### Fixed
- Long notes are no longer truncated. Sidebar cards and page rows now render the
  whole note (`white-space: pre-wrap`, `overflow-wrap: anywhere`) instead of a
  single line clipped with an ellipsis.
- The note editor grows with its content up to `min(40vh, 240px)` and scrolls
  beyond that, instead of being capped at a fixed 124px with
  `overflow-y: hidden`, which made overflowing text unreachable.
- Grouped list rules on the Bookmarks page are now scoped with a descendant
  selector, so they no longer override the sidebar list flex/scroll rule.

### Changed
- Card action buttons (edit/delete) stay pinned to the card's top-right corner
  when the card grows taller.
- The JS auto-grow fallback uses the same `min(40vh, 240px)` cap as the CSS.

## [4.0.0] - 2026-11-23 — dsh-redmark

First public GitHub release of `dsh-redmark`: a DSH Cordis web bundle for
bookmarking turns in long conversations and jumping back to them precisely.

### Added
- Standard project scaffolding adapted to a DSH Cordis web bundle:
  `.github/workflows/ci.yml`, `scripts/check-bundle.js`, `test/bundle.test.js`,
  `.gitignore`, `.env.example`, `LICENSE`, `CONTRIBUTING.md`, and `docs/`.
- Repository metadata (`repository`, `homepage`, `bugs`, `keywords`, `license`,
  `author`) pointing at https://github.com/namei2001/dsh-redmark.
- Bilingual entry points: English `README.md` and Chinese `README.zh-CN.md`
  covering features, install, template mapping, data/privacy, diagnostics, and
  development commands.

### Changed
- Consolidated runtime identifiers: package id `@local/dsh-redmark`, bundle id
  `dsh-redmark`, web route `/dsh-redmark`, mirror `dsh-redmark.json`, trace log
  `dsh-redmark-trace.log`, and localStorage prefix `dsh.dsh-redmark.`.

## [3.1.6] - 2026-11-23

### Fixed
- Jump-back guard: stand down during in-flight jumps (`jumpInFlight`) so a
  concurrent re-pin could not cancel ChatView's pending navigation.
- Added a repair cap (200 restores) after which the guard stays pass-through
  until reload, avoiding runaway re-pin loops.

## [3.1.5] - 2026-11-23

### Fixed
- `railTurnOf` now reads the trailing number of the rail item's `aria-label`
  instead of rejecting the whole label. Localized labels can contain another
  digit, which previously broke every cross-turn jump.

## [3.1.4] - 2026-11-23

### Fixed
- Follow-tail guard: narrow repair to intentless, near-tail, quiet, cooled-down
  pin drops. Reader-initiated scrolls (intent within 700 ms) are now respected
  and never repaired.
- Guard made session-scoped to prevent cross-session carryover.

## [3.1.3] - 2026-11-23

### Changed
- `AddBookmarkButton` mounted into the toolbar's fixed 28 px reserved row as a
  flex item. A slot box mounted in the flow added 32–96 px per mount, crossing
  DSH's 24 px follow tolerance and silently unpinning the transcript.

## [3.1.2] - 2026-11-23

### Added
- Rail-driven jump path: resolve the `TurnNavigator` React fiber handle and call
  `onNavigate(item)` directly, never clicking/scrolling the rail (two writers
  caused flicker). Legacy pager fallback only when no rail handle exists.

## [3.1.1] - 2026-11-23

### Added
- Plan C anchor integration: reuse DSH's own `chatScroll` save/read anchors and
  `returnToBottom()` via React fiber. No synthetic scroll positions or events.
- Structured diagnostic trace mirrored to `dsh-redmark-trace.log`.

## [3.0.0] - 2026-11-23

### Added
- Initial V5 workbench release: dedicated bookmarks panel, right-side tab,
  header utilities, find bar (Ctrl/Cmd+F), and text-range bookmarks via the CSS
  Custom Highlight API.
