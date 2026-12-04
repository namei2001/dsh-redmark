# Usage

## Install / enable

dsh-redmark is installed as a DSH Cordis bundle. When developing from this
workspace it is linked into the desktop profile under the `@local/dsh-redmark`
id and `dsh-redmark` folder — see the README for the exact junction path. The
profile entry is a directory junction, so edits to the workspace take effect
after a DSH reload.

For a fresh install, load the project folder as a local bundle.
`cordis.patch.yml` inserts `id: dsh-redmark` / `name: '@local/dsh-redmark'`, and
`package.json` requests immediate Web client load with
`inject: ["@deepseek-ai/dsh-client-ui-conversation"]`.

## Add a bookmark

1. In a conversation, hover an assistant message and use the **bookmark** action
   in its toolbar (order 40). Or select text in the transcript and use the
   selection-menu "bookmark selection" action for a text-range bookmark.
2. Give it a note (≤ 8000 chars) and save. A `turn` bookmark pins a
   conversation turn; a `text` bookmark additionally captures a quote
   (≤ 3000 chars, formatting preserved), offsets, and prefix/suffix context.
3. Open the bookmarks panel from the session header utility, the sidebar panel
   list, or the right-side tab. Notes are scoped per session (max 500 each).

## Edit a note

Every card in the right-side tab and on the "All bookmarks" page has a pencil
button left of the delete button. Clicking it turns that card into an editor with
the note prefilled.

- `Enter` inserts a newline, `Cmd/Ctrl+Enter` saves, `Escape` cancels.
- The field wraps and grows with its content up to `min(45vh, 320px)`; there is
  no manual resize handle.
- Only the note is editable. A text bookmark's quote, offsets and node key are
  the anchors the jump resolves against, so the quoted passage is shown
  read-only while you edit and is never rewritten.

## Reading a saved passage

Quotes and notes render with their structure intact rather than as one flat run
of text.

A saved passage carries two copies of what you picked: `quote`, the flat text
the jump resolves against, and `rich`, the same passage with its block structure
written back out as Markdown. The transcript's own DOM is the source — the text
range alone is not enough, because a browser's `Range.toString()` emits a single
newline between a heading and its paragraph and drops list markers entirely.
Bookmarks saved before `rich` existed keep working: they render their flat quote.

- Headings, bullet and ordered lists, block quotes, pipe tables and horizontal
  rules render as themselves; nested lists keep their own indentation, a
  soft-wrapped item stays aligned under its own first line, and tables scroll
  sideways when too wide.
- Code blocks render as flat monospace inside the card — no sub-panel, no border,
  no per-block control — and wrap with the text around them.
- ASCII diagrams (box-drawing frames, aligned trees, pipe arrows) are the one
  exception: folding box art to pane width shreds it, so a diagram keeps its line
  breaks and scrolls sideways (thin scrollbar, no frame or fill).
- Inline `` `code` ``, `**bold**`, `*italic*`, `[label](https://…)` and bare
  `http(s)://` URLs are recognised. Only `http:` and `https:` links become
  clickable; any other scheme stays plain text.
- A passage or note over 8 lines or 420 characters collapses behind a fade with
  a **Show more / Show less** control.
- Clicking a card jumps to the bookmark, but not while you have text selected in
  it, and not when you click a link, a table or a diagram to scroll it.

## Reading the all-sessions page

Every conversation group is labelled with what it actually is:

- The conversation's own title. If the shell has not named it, the label falls
  back to the preview of its first prompt, then to the title stored with the
  bookmarks, and only then to a shortened session id (`session-2518f3a1`) shown as
  a quiet secondary label beside the name.
- The project the conversation belongs to — the last segment of its working
  directory, with the full path as the tooltip — and the window its bookmarks were
  collected in (one date plus both clock times when they share a day).
- The search box matches the conversation name and the project as well as notes,
  quotes and turn numbers, so `dsh-redmark` finds every bookmark taken in that
  repository.

Bookmarks saved before these labels existed are backfilled the first time the page
opens. They pick up whatever the sessions list can tell, and keep working with the
session id if it can tell nothing.

## Jump back

Click a bookmark to jump to its turn. The engine:

- scopes every query to the target session (`[data-conversation-session="<id>"]`)
  so a cross-session jump never lands in the wrong conversation;
- waits for a huge session to reach `openState === 'open'` (up to 30 s wall clock)
  instead of giving up while the Chat flow is still unmounted;
- reuses DSH's own scroll anchors (`Plan C`) and navigation rail rather than
  writing scroll positions itself;
- pages in older history if the turn is not yet mounted (up to 240 pages, with
  a 20 s no-progress guard);
- bisects the scrollport to land precisely on the target turn row;
- for a **text** bookmark, skips the turn-row centring and walks the scrollport
  to the quoted passage instead. The walk is progress-bounded (wall clock plus a
  stall detector), and it alternates with paging up to four rounds so a passage
  deep inside a huge Turn is reachable in one click. Landing on the Turn alone
  is never reported as a successful jump if the quote walk failed;
- repaints text-range highlights until the virtualized row is present.

If you deliberately scroll during a jump or switch sessions, the jump aborts
cleanly rather than fighting you.

## Find in conversation

Press `Ctrl/Cmd+F` while the transcript is focused to open the find bar. It
never intercepts typing inside editable fields. Matching turns are highlighted
and navigable with next/previous.

## Data and privacy

| Item | Location | Purpose |
| --- | --- | --- |
| Bookmark store (primary) | browser `localStorage` key `dsh.dsh-redmark.<sessionId>` | Authoritative, per-session bookmarks |
| Legacy store (adopted) | an older `dsh.*.<sessionId>` localStorage key | Adopted and copied forward on first use; left intact |
| Durability mirror | `%USERPROFILE%\.dsh\dsh-redmark.json` (or `<DSH_HOME>/...`) | Best-effort JSON mirror; 16 MiB cap |
| Legacy mirror (adopted) | an older `.dsh\*.json` mirror file | Loaded when `dsh-redmark.json` is absent |
| Diagnostic trace | `%USERPROFILE%\.dsh\dsh-redmark-trace.log` | Structured jump/guard metrics; 1 MiB rotation |
| Erase backup | `<DSH_HOME>/dsh-redmark*.erased-*`, `*.corrupt`, `*.bak-*` | Recovery on erase/corruption |

The Host endpoint is optional: if `webServer` is unavailable at apply time the
plugin logs `dsh-redmark: webServer unavailable, durability mirror disabled`
and continues from `localStorage`. The plugin reads **no API keys** and sends
data only to its own same-origin route (`/dsh-redmark`). Trace lines contain
structural metrics (gap, intent, row counts) — not conversation text or secrets.

## Reading the diagnostic trace

Open the log with:

```powershell
Get-Content "C:\Users\EDY\.dsh\dsh-redmark-trace.log" -Tail 120
```

Representative lines and what they mean:

```
guard: armed (follow-on-drop repair active) pinned=true
guard: arm growth=0 bm=4 spots=4,-715 rows=431 pinned=true
```

The 1.3 s arm-time growth probe must report `growth=0`: the add-bookmark trigger
is out of flow, so mounting it must not grow the transcript.

```
guard drop: gap=300 intentless=true nearTail=true streaming=false cooldown=true jumping=false grew=0 bm=4 rows=431
guard: re-pin after intentless drop (gap=300 restore#1 streaming=false)
```

A repair fires only when *all* narrow conditions hold. When you deliberately
scroll, subsequent `guard drop` lines show `intentless=false` (often with large
`grew=` values such as 192067 or 214493) and **no** re-pin — the reader's intent
is respected.

```
query="s" reset idx=0
scan ranges=227 idx=0
reveal idx=N/227 turn=63 ord=0 have=true
reveal align ok=true turn=63 before=... after=...
step delta=1 idx=N total=32
paint: session=... painted=0 missing=0 supported=true
```

These confirm find/range scanning, turn alignment (`align ok=true`), step
navigation, and highlight painting.

For jumps into large or still-loading sessions and to text bookmarks:

```
jump: root gate openState=open flow=true root=true mounted=session-abc|session-def
jump: turn=63 ok=true pages=8 reason=- kind=text key=14:assistant-step68:76
jump: quote centred ok=true reason=- steps=214 turn=63 key=14:assistant-step68:76
jump: quote not mounted (reason=el) turn=63 round=1, asking the rail to load through it
```

`root gate` shows the session snapshot's `openState` and which sessions are
currently mounted. `quote centred ok=true` means the walk reached the passage;
`ok=false` with `reason=stuck` (scrollport clamped) or `budget` means the reader
should scroll a little into that Turn and click again. `reason=text-missing`
means the stored quote no longer exists. Backups of earlier tuning rounds are
kept next to the live log as `dsh-redmark-trace.log.bak-*`.

## Verification commands

```powershell
$node = "C:\Users\EDY\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node --check "C:\Users\EDY\Documents\deepseek-harness\default-workspace\dsh-redmark\client.js"
& $node --check "C:\Users\EDY\Documents\deepseek-harness\default-workspace\dsh-redmark\index.js"
& $node "C:\Users\EDY\Documents\deepseek-harness\default-workspace\dsh-redmark\scripts\check-bundle.js"
& $node --test --experimental-test-isolation=none "C:\Users\EDY\Documents\deepseek-harness\default-workspace\dsh-redmark\test\bundle.test.js"
```
