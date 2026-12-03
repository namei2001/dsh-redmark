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
  assert.match(src, /h\(FormattedText, \{ text: bm\.quote, variant: 'quote', foldable: false \}\)/)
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

test('legacy localStorage keys and mirror files are adopted, not dropped', () => {
  const client = read('client.js')
  assert.match(client, /LEGACY_STORE_PREFIX = 'dsh\.session-bookmarks\.'/)
  assert.match(client, /LEGACY_ENDPOINT = '\/session-bookmarks'/)
  assert.match(client, /store: migrated legacy key/)
  const host = read('index.js')
  assert.match(host, /LEGACY_FILE = join\(HOME, 'session-bookmarks\.json'\)/)
  assert.match(host, /readFile\(LEGACY_FILE/)
})

test('no real secrets are checked in', () => {
  const env = read('.env.example')
  assert.match(env, /DSH_HOME=/)
  // The example must not contain a real key of any kind.
  assert.doesNotMatch(env, /sk-[A-Za-z0-9]{16,}/)
  assert.doesNotMatch(env, /OPENAI_ADMIN_KEY\s*=\s*[A-Za-z0-9]/)
})
