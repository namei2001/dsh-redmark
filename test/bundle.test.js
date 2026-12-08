import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')

test('package.json is a complete DSH bundle manifest', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, '@local/dsh-redmark')
  /* Shape only: pinning the exact version here turned every release into a test
     edit, and a stale pin never caught anything the release itself did not. */
  assert.match(pkg.version, /^4\.\d+\.\d+$/)
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.private, true)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))
  for (const f of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'icon.svg']) {
    assert.ok(pkg.files.includes(f), `package.json files[] missing ${f}`)
  }
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
})

test('icon.svg is a self-contained coral bookmark with a cut-out ring', () => {
  const svg = read('icon.svg')
  // Plugin Manager loads the icon as an image and enforces this ceiling itself.
  assert.ok(Buffer.byteLength(svg, 'utf8') <= 256 * 1024, 'icon must stay under 256 KiB')
  // 36x36 is the documented drawing size, and Plugin Manager draws the tile, so
  // the artwork must not carry a background of its own.
  assert.match(svg, /width="36" height="36" viewBox="0 0 36 36"/)
  assert.doesNotMatch(svg, /<rect/, 'no background tile: the panel draws one')
  // Rendered through an <img>, so the colour has to be literal — currentColor
  // would resolve to black instead of the coral the design calls for.
  assert.doesNotMatch(svg, /currentColor/, 'the icon must not depend on currentColor')
  assert.match(svg, /fill="#F43B30"/)
  // The ring is white by design; its eye is a real hole. Two subpaths under
  // evenodd fill the ring band and leave the centre unpainted, so the tile shows
  // through the middle instead of a white puck being glued on top.
  assert.match(svg, /fill="#fff" fill-rule="evenodd"/)
  // Self-contained geometry only: no scripts, styling, animation, or raster.
  for (const bad of ['<script', '<style', '<foreignObject', '<image', '<animate', '<text']) {
    assert.ok(!svg.includes(bad), `icon must not contain ${bad}`)
  }
})

test('cordis.patch.yml inserts the bundle', () => {
  const patch = read('cordis.patch.yml')
  assert.match(patch, /insert:/)
  assert.match(patch, /@local\/dsh-redmark/)
  assert.match(patch, /id:\s*dsh-redmark/)
})

test('locale files carry title and description', () => {
  for (const lang of ['en', 'zh']) {
    const meta = JSON.parse(read(`locale/${lang}.json`)).meta
    assert.ok(meta.title && meta.title.length > 0)
    assert.ok(meta.description && meta.description.length > 0)
  }
})

test('host half declares its webServer inject and route constants', () => {
  const src = read('index.js')
  assert.match(src, /export const inject = \['webServer'\]/)
  assert.match(src, /export function apply\(ctx\)/)
  assert.match(src, /\/dsh-redmark/)
  assert.match(src, /TRACE_MAX_BYTES = 1024 \* 1024/)
  assert.match(src, /MAX_LIST = 500/)
  assert.match(src, /MAX_NOTE = 8000/)
  assert.match(src, /MAX_DB_BYTES = 16 \* 1024 \* 1024/)
})

test('both halves agree on the note cap', () => {
  const host = /const MAX_NOTE = (\d+)/.exec(read('index.js'))
  const client = /const MAX_NOTE = (\d+)/.exec(read('client.js'))
  assert.ok(host, 'index.js declares MAX_NOTE')
  assert.ok(client, 'client.js declares MAX_NOTE')
  assert.equal(client[1], host[1])
})

test('client half registers the panel, slots and jump-back machinery', () => {
  const src = read('client.js')
  assert.match(src, /window\.__ModuleLoader__\.load/)
  assert.match(src, /PANEL_ID = 'dsh-redmark'/)
  assert.match(src, /sidebar\.panellist/)
  assert.match(src, /conversation\.chat\.assistant-actions/)
  assert.match(src, /TURN_ROW_SELECTOR = '\[data-chat-turn\]'/)
  assert.match(src, /function startFollowGuard/)
  assert.match(src, /function jumpViaRail/)
  assert.match(src, /function railHandle/)
  assert.match(src, /anchorStore/)
})

test('client half guards session-scoped jumps and passage centring', () => {
  const src = read('client.js')
  // The sessions service must be injected for openState to be readable.
  assert.match(src, /const inject = \[[^\]]*'sessions'\]/)
  assert.match(src, /function sessionSnapshot\(sessionId\)/)
  assert.match(src, /openState === 'loading'/)
  assert.match(src, /openState === 'error'/)
  assert.match(src, /SESSION_CONTENT_SELECTOR = '\[data-conversation-session\]'/)
  assert.match(src, /querySelector\('\[data-conversation-session="' \+ escaped \+ '"\]'\)/)
  assert.match(src, /function sessionRoot\(sessionId\)/)
  assert.match(src, /async function centrePassage\(bm, sessionId, budgetMs\)/)
  assert.match(src, /async function revealQuotedNode\(bm, sessionId\)/)
  assert.match(src, /function nodeStepOf/)
  assert.match(src, /still-loading/)
  assert.match(src, /jump\.quotePending/)
})

test('the row editor saves on the chord, wraps on Enter, and never rewrites anchors', () => {
  const src = read('client.js')
  // Editing lives on the card itself; the old unmounted list view is gone.
  assert.match(src, /function MarkRow\(props\)/)
  assert.doesNotMatch(src, /function BookmarkView\(props\)/)
  assert.match(src, /className: 'dsh-bm-item is-editing'/)
  // Enter must insert a newline: only the Cmd/Ctrl chord commits.
  assert.match(src, /e\.key === 'Enter' && \(e\.metaKey \|\| e\.ctrlKey\)/)
  assert.doesNotMatch(src, /e\.key === 'Enter' && !e\.shiftKey/)
  // Both hosts pass an editor; only `note` is ever patched.
  assert.equal((src.match(/onEdit: edit,/g) || []).length, 2)
  assert.match(src, /updateBookmark\(bm\.sessionId, bm\.id, \{ note \}\)/)
  assert.match(src, /updateBookmark\(sessionId, bm\.id, \{ note \}\)/)
  assert.doesNotMatch(src, /updateBookmark\([^)]*nodeKey/)
  // The quoted passage stays readable while editing, rendered by the same
  // formatter as the card, and is never folded there.
  assert.match(src, /h\(FormattedText, \{ text: passageText\(bm\), variant: 'quote', foldable: false \}\)/)
})

test('both halves agree on the quote cap', () => {
  const host = /const QUOTE = (\d+)/.exec(read('index.js'))
  const client = /const MAX_QUOTE = (\d+)/.exec(read('client.js'))
  assert.ok(host, 'index.js declares QUOTE')
  assert.ok(client, 'client.js declares MAX_QUOTE')
  assert.equal(client[1], host[1])
  // 600 cut a fenced block in half and left a stray ``` behind.
  assert.ok(Number(client[1]) >= 2000, 'quote cap must allow a real passage')
})

test('the formatter is dependency-free, link-safe and single-pass', () => {
  const src = read('client.js')
  // Nothing may reach an HTML parser: transcript text is untrusted.
  assert.doesNotMatch(src, /innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML/)
  // Links are restricted to http(s) and never bubble a click into the card.
  assert.ok(src.includes('const SAFE_HREF = /^https?:\\/\\//i'), 'SAFE_HREF must whitelist http(s)')
  assert.match(src, /function safeHref\(url\)/)
  assert.match(src, /rel: 'noreferrer noopener'/)
  assert.match(src, /function stopMouse\(e\)/)
  // Block + inline parsers exist and are used by the card.
  for (const fn of ['parseBlocks', 'inlineNodes', 'renderBlock', 'FormattedText', 'normalizeBlockText', 'looksLikeDiagram']) {
    assert.match(src, new RegExp('function ' + fn + '\\('), `missing ${fn}`)
  }
  // Code and diagram blocks stay flat: one card must not become a stack of
  // bordered sub-panels with a corner button on each.
  assert.match(src, /className: 'dsh-bm-pre' \+/)
  assert.doesNotMatch(src, /dsh-bm-prebox/)
  assert.doesNotMatch(src, /dsh-bm-prebtn/)
  assert.doesNotMatch(src, /is-wrap/)
  // Code wraps so indentation survives inside a narrow rail; the pre itself
  // never becomes a scroll box.
  assert.match(src, /\.dsh-bm-pre\{[^}]*white-space:pre-wrap/)
  assert.match(src, /\.dsh-bm-pre\{[^}]*overflow-wrap:break-word/)
  assert.doesNotMatch(src, /\.dsh-bm-pre\{[^}]*overflow-x:auto/)
  // A diagram is the one exception: folding box art to pane width breaks it
  // apart, so it keeps its line breaks and scrolls sideways instead.
  assert.match(src, /\.dsh-bm-diagram\{[^}]*white-space:pre/)
  assert.match(src, /\.dsh-bm-diagram\{[^}]*overflow-x:auto/)
  assert.match(src, /'data-bm-noclick': diagram \? '1' : undefined/)
  // Folding is opt-in per card and its toggle is excluded from the click target.
  assert.match(src, /dsh-bm-fold/)
})

test('a selection keeps its shape and still resolves against the transcript', () => {
  const src = read('client.js')
  // The old capture collapsed every run of whitespace into one space.
  assert.doesNotMatch(src, /String\(range\.toString\(\) \|\| ''\)\.replace\(\/\\s\+\/g, ' '\)/)
  assert.match(src, /const quote = normalizeBlockText\(String\(range\.toString\(\) \|\| ''\)\)/)
  // The anchor contract is unchanged: offsets + prefix/suffix + node key.
  assert.match(src, /const offs = measureOffsets\(nodeEl, range\)/)
  assert.match(src, /prefix: full\.slice\(Math\.max\(0, offs\.start - 32\), offs\.start\)/)
  assert.match(src, /suffix: full\.slice\(offs\.end, offs\.end \+ 32\)/)
  // quoteRange compares flattened text on both sides, so line breaks cannot
  // break an existing anchor.
  assert.match(src, /flattenWithMap\(atOffsets\)\.flat === flattenWithMap\(quote\)\.flat/)
  // The text fallback skips a fence line instead of matching on it.
  assert.match(src, /FENCE_CLOSE\.test\(line\) \|\| FENCE_OPEN\.test\(line\)/)
})

test('the card body is a focusable div, not a button wrapping links', () => {
  const src = read('client.js')
  assert.match(src, /role: 'button'/)
  assert.match(src, /tabIndex: 0/)
  assert.doesNotMatch(src, /h\('button', \{\s*type: 'button',\s*className: 'dsh-bm-line'/)
  // A drag that left a selection behind must not open the bookmark.
  assert.match(src, /function hasLiveSelection\(node\)/)
  assert.match(src, /sel\.isCollapsed/)
  // …but the guard is scoped to the card, so a selection elsewhere in the
  // transcript cannot make the whole bookmark list dead to clicks.
  assert.match(src, /if \(hasLiveSelection\(row\)\) return/)
  assert.doesNotMatch(src, /if \(hasLiveSelection\(\)\) return/)
})

test('a captured passage carries its block structure without touching the anchor', () => {
  const client = read('client.js')
  // Captured on both sides of the seam: the transcript's element tree is turned
  // into Markdown, because Range.toString() only ever emits a single newline
  // between blocks and no list or heading markers at all.
  assert.match(client, /function selectionRichText\(range\)/)
  assert.match(client, /range\.cloneContents\(\)/)
  assert.match(client, /function richNode\(el, out, prefix\)/)
  // The tag table is the thing that makes an element tree into Markdown, so it
  // is asserted by its real shape rather than one escaped spelling.
  assert.match(client, /const RICH_INLINE = \{ STRONG: '\*\*'/)
  assert.match(client, /const RICH_BLOCKS = \{/)
  for (const tag of ['H1: 1', 'BLOCKQUOTE: 1', 'TABLE: 1', 'PRE: 1']) {
    const re = new RegExp(tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    assert.ok(re.test(client), 'structure capture is missing ' + tag)
  }
  // The structural copy is display-only and capped like the passage it describes.
  assert.match(client, /const MAX_RICH = \d+/)
  assert.match(client, /rich: rich !== '' && rich !== quote \? rich\.slice\(0, MAX_RICH\) : undefined/)
  // A fence must never be left open by truncation, or the tail renders as code.
  assert.match(client, /if \(fences % 2 === 1\) text \+= '\\n```'/)
  // The anchor fields are untouched by this change.
  assert.match(client, /quote: quote\.slice\(0, MAX_QUOTE\)/)
  assert.match(client, /const offs = measureOffsets\(nodeEl, range\)/)

  const host = read('index.js')
  assert.match(host, /const RICH = \d+/)
  assert.match(host, /rich: clipText\(raw\.rich, RICH\)/)
})

test('a bookmark without structure degrades to its plain quote', () => {
  const client = read('client.js')
  // One resolver owns the decision, so the editor and the card cannot disagree.
  assert.match(client, /function passageText\(bm\)/)
  assert.match(client, /const rich = typeof bm\.rich === 'string' \? bm\.rich\.trim\(\) : ''/)
  assert.match(client, /return rich !== '' \? rich : quote/)
  // Both render sites go through it.
  const uses = client.match(/text: passageText\(bm\)/g) || []
  assert.equal(uses.length, 2, 'the editor and the card must both render passageText(bm)')
  assert.doesNotMatch(client, /text: bm\.quote/)
  // Older entries simply have no `rich` field, and that is a supported state.
  assert.match(client, /rich: typeof raw\.rich === 'string' \? raw\.rich\.slice\(0, MAX_RICH\) : undefined/)
})

test('a bookmark records which conversation and repository it came from', () => {
  const client = read('client.js')

  // The title lives on the sessions LIST snapshot. The per-session snapshot
  // carries transcript state only, so reading it is what produced group
  // headers made of session ids.
  assert.match(client, /function sessionRow\(sessionId\)/)
  assert.match(client, /sessions\.list\.getSnapshot\(\)/)
  assert.match(client, /displayTitle/)
  assert.match(client, /projectionValues/)
  // Title order: live title, stored snapshot, then the short id.
  assert.match(client, /function sessionLabelOf\(bm\)/)
  assert.match(client, /return resolveSessionTitle\(bm\.sessionId\) \|\| bm\.sessionTitle \|\| shortSessionId\(bm\.sessionId\)/)
  // The group header prefers the live title over the stored one.
  assert.match(client, /g\.title = resolveSessionTitle\(g\.sessionId\) \|\| g\.snapshotTitle/)
  // With no name at all the short id becomes the heading itself, so two untitled
  // conversations stay distinguishable; only a named group demotes it to a label.
  assert.match(client, /g\.heading = g\.title \|\| shortSessionId\(g\.sessionId\)/)
  assert.match(client, /g\.idLabel = g\.title \? shortSessionId\(g\.sessionId\) : ''/)
  assert.match(client, /g\.heading,/)
  assert.doesNotMatch(client, /page\.untitled/)

  // Both write paths stamp the labels: the selection picker and the turn popover.
  assert.match(client, /sessionTitle: resolveSessionTitle\(sid\) \|\| currentSessionTitle\(\)/)
  assert.match(client, /projectPath: resolveSessionProject\(sid\)/)
  const turnSave = /const title = resolveSessionTitle\(sessionId\) \|\| currentSessionTitle\(\)/
  assert.match(client, turnSave)

  // The project is a path with a short label beside it, and both are searchable.
  assert.match(client, /function projectLabel\(path\)/)
  assert.match(client, /function resolveSessionProject\(sessionId\)/)
  assert.match(client, /function timeSpanLabel\(firstIso, lastIso\)/)
  assert.match(client, /projectLabel\(projectPath\)/)

  // Projection values for an unopened session are requested once per session,
  // not on every render.
  assert.match(client, /const projectionAsked = new Set\(\)/)
  assert.match(client, /function ensureSessionMetadata\(sessionIds\)/)
  assert.match(client, /refreshProjections/)

  // Backfill reuses the same resolver and only writes when something is missing.
  assert.match(client, /const missing = new Map\(\)/)
  assert.match(client, /if \(!bm\.sessionTitle && title\) patch\.sessionTitle = title/)

  // The host half mirrors the path, and both caps agree.
  const host = read('index.js')
  assert.match(host, /const PROJECT = 260/)
  assert.match(host, /projectPath: clipText\(raw\.projectPath, PROJECT\)/)
  assert.match(client, /const PROJECT_PATH_MAX = 260/)
})

test('legacy localStorage keys and mirror files are adopted, not dropped', () => {
  const client = read('client.js')
  assert.match(client, /LEGACY_STORE_PREFIX = 'dsh\.session-bookmarks\.'/)
  assert.match(client, /LEGACY_ENDPOINT = '\/session-bookmarks'/)
  assert.match(client, /store: migrated legacy key/)
  const host = read('index.js')
  assert.match(host, /LEGACY_FILE = join\(HOME, 'session-bookmarks\.json'\)/)
  assert.match(host, /readFile\(LEGACY_FILE/)
})

test('card actions sit on the metadata row instead of stealing body width', () => {
  const src = read('client.js')
  // They used to be a flex sibling of the card body, so they reserved a column
  // along the card's full height and every passage beneath them was laid out
  // narrower than the card. They are now overlaid on the head row.
  assert.match(src, /\.dsh-bm-item > \.dsh-bm-actions\{position:absolute;top:7px;right:11px/)
  assert.doesNotMatch(src, /\.dsh-bm-item > \.dsh-bm-actions\{align-self:flex-start\}/)
  // …and that row reserves exactly the gutter the buttons need, so a long
  // session label ellipses instead of running underneath them.
  assert.match(src, /\.dsh-bm-line > \.dsh-bm-meta\{padding-right:60px\}/)
  // The editing card keeps its actions in flow: it needs the width for the
  // editor, and reserving the gutter there would just shorten the meta row.
  // Asserted on the bare rule, so the scoped `.dsh-bm-line > .dsh-bm-meta`
  // selector above is not mistaken for it.
  assert.doesNotMatch(src, /[;{}\n]\.dsh-bm-meta\{[^}]*padding-right/)
  assert.match(src, /\.dsh-bm-edit-body \.dsh-bm-actions\{padding:0;justify-content:flex-end\}/)
  // Positioning needs a positioned card.
  assert.match(src, /\.dsh-bm-item\{position:relative;display:flex;align-items:stretch/)
})

test('the highlight keeps its light wash and turns to a fluorescent green in dark mode', () => {
  const src = read('client.js')
  // The light rule is the shipped one, unchanged.
  assert.match(src, /::highlight\(dsh-bm-mark\)\{background-color:rgba\(229,83,75,\.26\);/)
  // The dark theme is a second literal rule: ::highlight() does not resolve
  // custom properties, so a themed variable is not an option.
  const dark = /body\[data-ds-dark-theme\] ::highlight\(dsh-bm-mark\)\{([^}]*)\}/.exec(src)
  assert.ok(dark, 'the dark highlight rule must exist')
  const body = dark[1]

  // The dark rule is a green wash plus an underline colour, both literals. It
  // deliberately does not restate the underline itself, its thickness or its
  // offset — those come from the light rule above, and repeating them here would
  // make the two rules drift apart.
  assert.match(body, /background-color:rgba\(74,222,128,\.38\)/)
  assert.match(body, /text-decoration-color:rgba\(134,239,172,\.92\)/)
  // The glyphs keep the body colour: the wash carries the mark, so recolouring
  // the label would only cost legibility.
  assert.match(body, /color:inherit/)
  assert.doesNotMatch(body, /var\(/, 'the dark rule must stay literal')

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const relLum = (srgb) => srgb.reduce((sum, c, i) => {
    const x = c / 255
    const lin = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    return sum + lin * [0.2126, 0.7152, 0.0722][i]
  }, 0)
  const contrast = (a, b) => {
    const la = relLum(a)
    const lb = relLum(b)
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
  }
  const blend = (fg, alpha, bg) => fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)))

  const CARD = [35, 35, 36]
  const BODY = [245, 246, 247]
  const fill = hex('#4ade80')
  const underline = hex('#86efac')
  const face = blend(fill, 0.38, CARD)

  // The fill stays a translucent film rather than an opaque face. An opaque one
  // reads as a pasted sticker and stops dead at an inline-code chip's own
  // background; at .38 the card still shows through. Assert the composited face
  // stays clear of the card, which is what transparency means here.
  const faceVsCard = contrast(face, CARD)
  assert.ok(
    faceVsCard < 3,
    `the dark fill must stay a translucent film over the card, got ${faceVsCard.toFixed(2)}:1 ` +
      `(sampled 2.42:1 in headless Chrome)`,
  )
  // It does have to be visible, though: a wash nobody can see is not a mark.
  assert.ok(
    faceVsCard > 1.8,
    `the dark fill must read as a mark, got ${faceVsCard.toFixed(2)}:1 ` +
      `(sampled 2.42:1 in headless Chrome)`,
  )
  // Green, not yellow-green: a fluorescent green keeps blue well above red.
  assert.ok(
    fill[1] > fill[0] && fill[2] > fill[0],
    `the dark fill must be a green rather than a lime, got rgb(${fill.join(',')})`,
  )
  // The label keeps the body colour, so the wash alone has to leave it legible.
  const textOnFace = contrast(BODY, face)
  assert.ok(
    textOnFace >= 4.5,
    `unrecoloured text must stay above 4.5:1 on the wash, got ${textOnFace.toFixed(2)}:1 ` +
      `(measured 5.90:1 in headless Chrome)`,
  )
  // The underline is the only hard edge the wash has, so it must carry weight
  // against both the face it sits on and the card it is drawn over.
  const underlineVsFace = contrast(underline, face)
  assert.ok(
    underlineVsFace >= 4,
    `the underline must stand out against the wash, got ${underlineVsFace.toFixed(2)}:1 ` +
      `(sampled 4.61:1 in headless Chrome)`,
  )
  const underlineVsCard = contrast(underline, CARD)
  assert.ok(
    underlineVsCard >= 4.5,
    `the underline must stand out against the card, got ${underlineVsCard.toFixed(2)}:1 ` +
      `(measured 11.18:1 in headless Chrome)`,
  )
})



test('no real secrets are checked in', () => {
  const env = read('.env.example')
  assert.match(env, /DSH_HOME=/)
  // The example must not contain a real key of any kind.
  assert.doesNotMatch(env, /sk-[A-Za-z0-9]{16,}/)
  assert.doesNotMatch(env, /OPENAI_ADMIN_KEY\s*=\s*[A-Za-z0-9]/)
})
