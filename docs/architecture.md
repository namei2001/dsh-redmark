# Architecture

dsh-redmark is a DSH **Cordis web bundle**: a plain-ESM plugin with two
halves that load into different runtimes. It deliberately has **no npm
dependencies**; React/React-DOM are supplied by the host.

```
┌─────────────────────────── DSH desktop (Node) ───────────────────────────┐
│  index.js  (export const inject = ['webServer']; export function apply)   │
│    └─ webServer.register({ kind:'prefix', path:'/dsh-redmark' })    │
│         GET / HEAD / POST  →  dsh-redmark.json  (+ .trace.log)      │
└──────────────────────────────────┬───────────────────────────────────────┘
                                   │  same-origin JSON (best-effort)
┌──────────────────────────────────┴───────────────────────────────────────┐
│  client.js  (window.__ModuleLoader__.load({ id, factory }))               │
│    storage → slots → jump-back engine → diagnostics                        │
└───────────────────────────────────────────────────────────────────────────┘
```

## Host half — `index.js`

Injects `webServer` and registers a prefix route at `/dsh-redmark`.
The endpoint is **strictly best-effort**: the Web half remains fully functional
from `localStorage` when it is absent (apply() logs
`dsh-redmark: webServer unavailable, durability mirror disabled`).

- Storage file: `<DSH_HOME>/dsh-redmark.json` (default `~/.dsh/`), capped
  at `MAX_DB_BYTES = 16 MiB`.
- `load()` parses the JSON; on corruption the file is renamed `*.corrupt`
  rather than silently reset.
- `persist()` writes atomically via a temp file plus `rename`, serialized
  through a write chain.
- Records are sanitized server-side; `MAX_LIST = 500`, `MAX_NOTE = 8000`,
  `QUOTE = 3000`, `RICH = 3000`.
- Erasing all bookmarks keeps a `.erased-<timestamp>` backup.
- A failed write returns `507`, which the Web half treats as "not durable" and
  keeps the in-memory/localStorage copy authoritative.
- Same-origin checks (`sec-fetch-site` / `origin`) guard the route.

## Web half — `client.js`

Loaded through `window.__ModuleLoader__.load({ id: '@local/dsh-redmark',
factory(require) {...} })`. The exported module is
`{ name: '@local/dsh-redmark', inject, apply }` with:

```
inject = ['slots','locale','layout','uiWorkspace','sidebarRightTabs','sidebarRight']
```

### Storage and mirroring

- Primary store is `localStorage` under `dsh.dsh-redmark.<sessionId>`,
  with an in-memory `Map` cache, a `subscribe`/`notify` listener set, and a
  `sanitize(list)` pass that drops malformed records, deduplicates ids, and caps
  the list at `MAX_LIST = 500`.
- **Legacy-data compatibility**: on first read, bookmarks stored under an older
  localStorage key are adopted and copied forward to `dsh.dsh-redmark.<sessionId>`
  (the old copy is left intact). The all-sessions page scans both prefixes, and
  the Host loads an older mirror file when `dsh-redmark.json` is absent, so no
  existing bookmarks are lost.
- `writeStore(sessionId, list, explicit)` mirrors to the Host endpoint; an empty
  list is only mirrored when `explicit === true`. Failed mirrors are retried by
  `flushMirror` on a 15 s interval.
- Bookmark kinds: `text` and `turn`. A record carries `{id, turn, seq, note,
  createdAt, kind, nodeKey, quote(≤MAX_QUOTE), rich(≤MAX_RICH), start, end,
  prefix(≤40), suffix(≤40), sessionTitle(≤120), projectPath(≤260)}`.
- `rich` is the structural copy of a picked passage, written as Markdown by
  `selectionRichText(range)` from `range.cloneContents()`: headings, bullet and
  ordered lists, block quotes, pipe tables, fences and inline emphasis are
  reconstructed from the element tree. It exists because `Range.toString()` emits
  a single newline between blocks and drops every list marker, so a passage could
  not be re-parsed into the shape the reader selected. `quote` remains the anchor
  the jump resolves against; `rich` is display-only, optional on older records,
  and `passageText(bm)` falls back to `quote` whenever it is missing or empty.
- `sessionTitle` and `projectPath` are display-only labels for the all-sessions
  page. They come from the **sessions list** snapshot
  (`sessions.list.getSnapshot().byId[id]`), which is where the shell publishes a
  conversation's title, its `cwd` and its loaded projection values; the
  per-session snapshot (`sessions.binding(id).session.getSnapshot()`) carries
  transcript state only and never had a title. Resolution order is the shell's
  `displayTitle`, then an explicit `title`, then the `title` projection, then the
  preview of the first prompt from the `turnOutline` projection, then the value
  stored on the row, and only then a shortened session id. The project comes from
  `cwd`, falling back to the `workingDirectory` projection.
- Loading the page backfills both fields for rows that lack them, writing only the
  missing ones so the write notification cannot retrigger the effect. A
  conversation whose projections have not arrived gets one
  `refreshProjections(sessionId)` call per session, deduplicated by
  `projectionAsked`; a failure leaves the weaker label in place.

### Slots

Each registration in `apply(ctx)` is wrapped in `try/catch` so one missing slot
never disables the rest:

| Slot | Purpose |
| --- | --- |
| `conversation.chat.assistant-actions` (id `dsh-redmark-add`, order 40) | Add-bookmark trigger in the message toolbar |
| `sidebar.panellist` (id `dsh-redmark`, order 30) | Dedicated bookmarks panel |
| `main` (key `dsh-redmark`) | Panel content |
| `sidebarRightTabs` + `sidebar.right.pane.tab` | Right-side tab and pane |
| `conversation.session.header.utilities` (orders 40/41) | Open-panel and find buttons |
| `conversation.composer.dock` | Find-in-conversation bar |
| text-selection tools | "Bookmark selection" action |

The find bar intercepts `Ctrl/Cmd+F` in the capture phase but never steals keys
from editable fields.

### Rendering a passage (`FormattedText`)

A bookmark renders in two places — a card in the right pane / all-bookmarks
page, and read-only beside the note editor. Both go through `FormattedText`,
which is dependency-free: `parseBlocks` splits text into block records and
`renderBlock` turns each record into React elements.

- **Block pass** (`parseBlocks`, single linear scan): fenced code, headings,
  rules, block quotes, bullet/ordered lists, pipe tables, ASCII diagrams, and
  paragraphs. Fences are tracked with a boolean, so an unterminated fence
  consumes the rest of the passage rather than re-scanning.
- **Diagram detection** (`looksLikeDiagram`): a run of lines counts as a diagram
  when at least two of them carry box-drawing characters or ASCII frame glyphs
  and the hits are at least half the run. A prose sentence quoting one `—` stays
  a paragraph.
- **Inline pass** (`inlineNodes`, depth-limited to 3): inline code, bold,
  italics, `[label](url)` and bare URLs. Bare URLs use a sticky regex pinned
  with `lastIndex`, so linkification stays O(n) on a hostile input.
- **Link safety**: `safeHref` accepts only `http:`/`https:`; anything else
  degrades to plain text. Links are anchors with `rel="noreferrer noopener"` and
  an `onClick`/`onMouseDown` pair that stops the event, so a link inside a card
  never triggers the card's jump.
- **Overflow**: code renders flat and `pre-wrap`s with the surrounding prose; a
  diagram keeps `white-space: pre` with `overflow-x: auto` so box art stays
  aligned, and carries `data-bm-noclick` so a scrollbar drag never opens the
  card. Neither gets a sub-panel frame or a per-block control — one bookmark is
  one card. A note stays `pre-wrap` so Chinese prose wraps naturally.- **Folding**: over 8 lines or 420 characters, the body collapses behind a fade
  with an expand control (`FOLD_LINES` / `FOLD_CHARS`).

The card body is a `div` with `role="button"` and `tabIndex=0` rather than a
`button`, because a `button` may not contain the links, tables and scrollers the
formatter produces. Jumps are suppressed while a text selection is live
(`hasLiveSelection`), and every interactive child carries
`data-bm-noclick="1"` so a click on it never reaches the card.

### Jump-back engine (the heavily optimized part)

This area was tuned across many rounds against a diagnostic trace. The guiding
principle: **call DSH's own functions; never write scroll positions or fake
scroll events.**

- **Plan C anchor integration** (`anchorStore`, `readAnchor`, `restoreAnchor`):
  reach DSH's `chatScroll {save, read}` store and the `scroll` handle's
  `returnToBottom()` through React fibers (`__reactFiber$`). `save(null)` means
  "reopen at tail"; `save(position)` pins. DOM fallback for the scroll handle is
  `button[class*="toBottom"]`.
- **Session-scoped queries** (`sessionRoot`, `q`/`qa`/`findScroller`): the shell
  wraps each conversation in `[data-conversation-session="<id>"]`; with several
  conversations mounted, a bare `document.querySelector` grabs the first (wrong)
  one. All jump queries are scoped to the bookmark's own session; when that
  session is not mounted yet `sessionRoot` returns `null` so the caller waits
  instead of acting on a stranger's DOM. The client injects the `sessions`
  service to read the session snapshot's `openState`.
- **Rail-driven jump** (`railHandle`, `jumpViaRail`): find the `TurnNavigator`
  fiber (props `{items, onNavigate, activeTurn}`) up to 30 levels up and call
  `onNavigate(item)` directly. Clicking/scrolling the rail as a second writer
  caused flicker, so it is avoided. `railTurnOf` parses the **trailing** number
  of the item's `aria-label` — localized labels may contain another digit, and
  rejecting the whole label broke every cross-turn jump. `jumpViaRail` increments
  `jumpInFlight` for the whole request so a concurrent re-pin cannot cancel
  ChatView's pending navigation; it waits up to 60 s for the landed row and
  returns a reason (`not-in-items`, `threw`, `no-handle`, `aborted`, `no-landing`).
- **`jumpToTurn`**: first waits (wall clock, 30 s) for the Chat flow to mount,
  consulting `openState` (a huge transcript stays `loading` with no flow in the
  DOM) and reporting `still-loading` at the deadline. Fast path via `settleOn`
  when the row is already mounted; otherwise `jumpViaRail`, with a legacy pager
  fallback **only** when the rail reports `no-handle`. Phase 1 pages older
  history (up to 240 iterations, 20 s no-progress wall clock) by nudging
  `scrollTop` 1→0 to trigger history consumption and clicking "load older";
  Phase 2 bisects the scrollport with `JUMP_PROBES = 48` plus a near sweep.
  The mount wait is wall-clock based (an earlier 180-frame budget expired on a
  7.8M-token session), and a cached scrollport is re-resolved each phase because
  a stale node silently ignores writes.
- **Text-range bookmarks** use the CSS Custom Highlight API
  (`makeHighlight`/`CSS.highlights`) and are repainted on a slow poll plus
  scroll, because the transcript virtualizes its rows. For a text bookmark the
  turn-row centring is skipped (`landTurn=false`) so the passage owns the single
  visible motion. `findQuoteInTurn`/`locateQuoteByText` prefer the stored node's
  kind+step when matching a quote, so a re-keyed node or a short quote that also
  appears in a reasoning node lands on the right paragraph.
- **Quoted-passage centring** (`revealQuotedNode` → `centrePassage`): landing on
  the Turn is not landing on the quote — one Turn of a large session is itself
  dozens of screens tall. The reader's anchor is snapshotted around the walk and
  restored afterwards; `centrePassage` walks one screen at a time while it keeps
  making progress, bounded by wall-clock time and a stall detector (eight
  non-moving writes), not by a step count. When the passage is still missing,
  DSH's own navigation (`jumpViaRail` → `navigateToTurn` → `loadThrough(seq)`)
  pages through that Turn and the walk is retried, up to four rounds. The
  success toast is only shown when the passage walk actually succeeded;
  otherwise it says the quoted passage is not loaded yet.
- **UI polish**: notes render in full (`pre-wrap`) and the note editor grows up
  to `min(40vh, 240px)` then scrolls; light-theme surfaces use a `--bm-*` token
  bridge so cards stay distinct against DSH's equal-value base layers.

### Follow-tail guard (`startFollowGuard`)

Symptom: while a reply streams, the transcript silently stops following the
tail and slides back to the user's own message.

Measured root cause: the pin is dropped with **no reader gesture**
(`intentAge=none`) while `scrollHeight` grows; DSH interprets any `scrollTop`
movement as reader intent and drops `followingTail` during reflow. The repair
is intentionally narrow — all of these must hold:

1. the pin was on and then gone;
2. no intent stamped within 700 ms (quiet) — reader-initiated scrolls are
   respected, never repaired;
3. near tail, `gap < 600` px;
4. cooldown elapsed — each repair re-arms `cooldownUntil = now + 220` ms
   (220 ms, not seconds);
5. no jump in flight (`jumpInFlight === 0`).

Deliberate non-goals, learned from the trace:

- **No gap-based repair** — a pinned-but-idle view shows a ~240 px gap because
  of the input fold; "fixing" the gap would fight normal layout.
- **Streaming is not required** — the drop arrives ~0.62 s after arming when
  per-turn triggers mount, so gating on streaming missed the case.
- A repair cap of **200** restores; beyond that the guard stays pass-through
  until reload, avoiding runaway re-pin loops.
- Guard state is session-scoped (`guardSession`/`resetState`) to avoid
  cross-session carryover, and intent is stamped only for gestures inside the
  transcript scroller.

The add-bookmark trigger was also moved into the toolbar's pre-reserved 28 px
row as a flex item: mounting a slot box in the flow added 32–96 px per mount,
crossing DSH's 24 px follow tolerance and silently unpinning the view.

### Diagnostics

`trace()`/`traceForce()` POST same-origin JSON `{lines}` to
`/dsh-redmark/trace`; every failure is swallowed so diagnostics can never
break the feature. The Host appends to `<DSH_HOME>/dsh-redmark-trace.log`,
capped at 200 lines × 400 chars per flush and rotated at `TRACE_MAX_BYTES = 1 MiB`.

Trace families: `guard: armed`, `guard: arm growth=...`, `guard drop: gap=...
intentless=... nearTail=... streaming=... cooldown=... jumping=... grew=...
bm=... rows=... top=... sh=...`, `guard: re-pin after intentless drop`,
`query=...`, `scan ranges=...`, `reveal ... align ok=true`, `step delta=...`,
and `paint: ...`. See [usage.md](usage.md) for how to read them.
