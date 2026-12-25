// The delivery path: the scripts that build and check what ships, the
// contract the app fetches at runtime, and the hygiene of the repo's own
// records.
//
// Application coverage says nothing about whether software ships (CON-COV-001).
// folio's unit suite reached 86% while the linter's refusal had never been
// exercised, the preview builder's output was never inspected by anything but
// a browser, and two spec files sat truncated to zero bytes in main. This file
// tests the layer that moves content from the repo to a reader.

import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { after, test } from 'node:test'
import { promisify } from 'node:util'

const execFileP = promisify(execFile)
const ROOT = new URL('..', import.meta.url).pathname
const CONTENT = join(ROOT, 'public/content')

const run = async (args: string[]) => {
  try {
    const { stdout } = await execFileP(process.execPath, ['--experimental-strip-types', ...args], {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    })
    return { code: 0, out: stdout }
  } catch (err) {
    const e = err as { code?: number; stdout?: string; stderr?: string }
    return { code: e.code ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

/* ------------------------------------------------------- the linter gate --- */

test('the linter passes the real content', async () => {
  const { code, out } = await run([join(ROOT, 'tools/lint/cli.ts')])
  assert.equal(code, 0, `linter should pass shipped content:\n${out}`)
  assert.match(out, /Content OK/)
})

test('the linter REFUSES malformed content, with a message naming the file', async () => {
  // A gate only ever run against good input has never been watched fail.
  const dir = mkdtempSync(join(tmpdir(), 'folio-lint-'))
  try {
    const pack = join(dir, 'packs/broken')
    mkdirSync(join(pack, 'sessions'), { recursive: true })
    mkdirSync(join(pack, 'concepts'), { recursive: true })
    writeFileSync(join(dir, 'catalog.json'), JSON.stringify({
      packs: [{ id: 'broken', path: 'packs/broken' }],
      floors: [{ id: 'f', name: 'F', about: 'A.', halls: ['broken'] }],
    }))
    writeFileSync(join(pack, 'folio.json'), JSON.stringify({
      id: 'broken', title: 'Broken', concepts: ['ghost'], sessions: ['01-bad.json'],
    }))
    // Two deliberate defects: a concept with no file, and a quiz whose
    // answerIndex points past the end of its choices.
    writeFileSync(join(pack, 'sessions/01-bad.json'), JSON.stringify({
      id: 'bad', kind: 'quiz', title: 'Bad', conceptIds: [],
      questions: [{ prompt: 'q', choices: ['a', 'b'], answerIndex: 9 }],
    }))
    const { code, out } = await run([join(ROOT, 'tools/lint/cli.ts'), '--content', dir])
    assert.equal(code, 1, `linter must exit 1 on malformed content:\n${out}`)
    assert.match(out, /ghost/, 'the missing concept should be named')
    assert.match(out, /answerIndex/, 'the out-of-range answer should be named')
    assert.doesNotMatch(out, /ERROR +content\/catalog\.json/, 'and the catalog itself is good, so it is not what failed')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/* ---------------------------------------------------- the preview builder --- */

// A private build directory, built once for the tests below that read it.
// Rebuilding the shared .preview/ is how this suite used to pull files out
// from under a running e2e (specs/015-delight task 18c), and two of these
// suites at once out from under each other.
const PREVIEW_DIR = mkdtempSync(join(tmpdir(), 'folio-preview-'))
after(() => rmSync(PREVIEW_DIR, { recursive: true, force: true }))
let built: Promise<{ code: number; out: string }> | null = null
const buildPreview = () => (built ??= run([join(ROOT, 'tools/preview/build.mjs'), '--out', PREVIEW_DIR]))

test('the preview build emits runnable JS with every vite-ism patched', async () => {
  const { code, out } = await buildPreview()
  assert.equal(code, 0, `preview build should succeed:\n${out}`)

  const srcDir = join(PREVIEW_DIR, 'src')
  const files: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (full.endsWith('.js')) files.push(full)
    }
  }
  walk(srcDir)
  assert.ok(files.length >= 40, `expected the whole module graph, got ${files.length}`)

  for (const file of files) {
    const code_ = readFileSync(file, 'utf8')
    const rel = file.slice(srcDir.length + 1)
    // The three vite-isms must all be gone, or the module graph dies in the
    // browser and every page renders blank — a bug class folio has shipped.
    assert.ok(!code_.includes('import.meta.env'), `${rel}: import.meta.env survived`)
    assert.ok(!code_.includes('import.meta.glob'), `${rel}: import.meta.glob survived`)
    assert.ok(!/^import\s+'\.\/style\.css'/m.test(code_), `${rel}: css import survived`)
    // Extensionless relative specifiers are the respell bug that 404'd routes.
    const bad = [...code_.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)]
      .map((m) => m[1])
      .filter((spec) => !/\.(js|css|svg|png|json)$/.test(spec))
    assert.deepEqual(bad, [], `${rel}: unrespelled specifiers ${bad.join(', ')}`)
  }
})

test('the preview build refuses to delete a directory that is not its own', async () => {
  // The builder rm -rf's its output before writing it, so --out is guarded by
  // construction (CON-PROC-006). Test the refusal, not only the success: a
  // directory next to the allowed ones, holding something that must survive.
  //
  // EVERY path offered here is disposable. A broken guard runs rm -rf on
  // whatever this test hands it, and the first draft handed it the repo
  // root — reached only if an earlier path happened to be refused. Mutating
  // the guard showed how close that was: the loop stopped one path short.
  // The paths below differ from the allowed ones in each way the guard
  // checks — wrong prefix, right prefix in the wrong parent, a deeper path.
  const victim = mkdtempSync(join(tmpdir(), 'not-folio-'))
  try {
    writeFileSync(join(victim, 'keep.txt'), 'precious')
    for (const out of [victim, join(victim, 'folio-preview-x'), join(victim, 'deeper', 'still')]) {
      const { code, out: log } = await run([join(ROOT, 'tools/preview/build.mjs'), '--out', out])
      assert.equal(code, 2, `--out ${out} must be refused:\n${log}`)
      assert.match(log, /refusing to build into/)
    }
    const { code } = await run([join(ROOT, 'tools/preview/build.mjs'), '--out'])
    assert.equal(code, 2, 'a bare --out is refused too, not read as the default')
    assert.equal(readFileSync(join(victim, 'keep.txt'), 'utf8'), 'precious', 'and nothing was touched')
  } finally {
    rmSync(victim, { recursive: true, force: true })
  }
})

test('every emitted preview module actually parses', async () => {
  // Type-stripping can emit something syntactically broken; the browser finds
  // out at runtime, which is exactly when nobody is watching.
  const { code } = await buildPreview()
  assert.equal(code, 0, 'preview build should succeed')
  const srcDir = join(PREVIEW_DIR, 'src')
  const files: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (full.endsWith('.js')) files.push(full)
    }
  }
  walk(srcDir)
  const failures: string[] = []
  for (const file of files) {
    const res = await execFileP(process.execPath, ['--check', file]).then(
      () => null,
      (err: { stderr?: string }) => `${file.slice(srcDir.length + 1)}: ${(err.stderr ?? '').split('\n')[1] ?? 'syntax error'}`,
    )
    if (res) failures.push(res)
  }
  assert.deepEqual(failures, [], `modules failed to parse:\n${failures.join('\n')}`)
})

/* ------------------------------------------------ external dependencies --- */

test('the app reaches only the external origins we have accepted', () => {
  // NOT "no external URLs" — that would be a lie. style.css imports Google
  // Fonts at runtime, which is a real availability and privacy dependency and
  // the reason the offline experience falls back to system fonts. The gate is
  // that the SET does not grow without someone deciding it should.
  const ACCEPTED = new Set(['https://fonts.googleapis.com', 'https://fonts.gstatic.com'])
  const sources = ['index.html', 'src/style.css', 'public/sw.js', 'public/manifest.webmanifest']
  const found = new Set<string>()
  for (const rel of sources) {
    const text = readFileSync(join(ROOT, rel), 'utf8')
    for (const m of text.matchAll(/https?:\/\/[^\s"')]+/g)) {
      // data: URIs and SVG namespaces are not network dependencies.
      if (m[0].includes('www.w3.org')) continue
      found.add(new URL(m[0]).origin)
    }
  }
  const unexpected = [...found].filter((o) => !ACCEPTED.has(o))
  assert.deepEqual(unexpected, [], `new external origin(s): ${unexpected.join(', ')} — add deliberately or remove`)
})

test('the service worker leaves cross-origin requests alone', () => {
  // Caching Google Fonts would quietly make the SW responsible for a third
  // party's availability. It declines on purpose; assert the decline.
  const sw = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
  assert.match(sw, /self\.addEventListener\(\s*'fetch'/, 'the SW must handle fetch (installability requires it)')
  assert.match(sw, /url\.origin\s*!==\s*self\.location\.origin/, 'cross-origin requests must be skipped')
  assert.match(sw, /VERSION\s*=/, 'the cache name must be versioned so activate can drop old ones')
})

/* ------------------------------------------- the contract, served as HTTP --- */

test('every pack loads over HTTP exactly as the app asks for it', async () => {
  // Linting the disk proves the files are correct. It does not prove they are
  // REACHABLE: a case-mismatched filename or a pack directory missing from the
  // deployed output lints clean and 404s in a browser. Assert from the reader's
  // side (CON-COV-003).
  const MIME: Record<string, string> = {
    '.json': 'application/json', '.md': 'text/markdown', '.html': 'text/html',
  }
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
    const file = join(ROOT, 'public', path)
    if (!existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  // Port 0: the OS picks a free one. A fixed 8139 made two unit runs at once
  // fail each other with EADDRINUSE (specs/015-delight task 18c).
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  const port = (server.address() as { port: number }).port
  try {
    const base = `http://127.0.0.1:${port}/content`
    const catalog = await (await fetch(`${base}/catalog.json`)).json() as { packs: { id: string; path: string }[] }
    assert.ok(catalog.packs.length >= 13, 'the catalog should serve every pack')

    let concepts = 0
    let sessions = 0
    for (const ref of catalog.packs) {
      const metaRes = await fetch(`${base}/${ref.path}/folio.json`)
      assert.ok(metaRes.ok, `${ref.id}: folio.json is not reachable (${metaRes.status})`)
      const meta = await metaRes.json() as { concepts: string[]; sessions: string[] }

      for (const slug of meta.concepts) {
        const res = await fetch(`${base}/${ref.path}/concepts/${slug}.md`)
        assert.ok(res.ok, `${ref.id}/${slug}.md unreachable (${res.status})`)
        const body = await res.text()
        assert.ok(body.trim().length > 0, `${ref.id}/${slug}.md served empty`)
        concepts += 1
      }
      for (const file of meta.sessions) {
        const res = await fetch(`${base}/${ref.path}/sessions/${file}`)
        assert.ok(res.ok, `${ref.id}/${file} unreachable (${res.status})`)
        const data = await res.json() as { kind?: string; id?: string }
        assert.ok(data.kind && data.id, `${ref.id}/${file} served without kind/id`)
        sessions += 1
      }
    }
    assert.ok(concepts >= 60 && sessions >= 170, `served ${concepts} concepts / ${sessions} sessions`)
  } finally {
    server.close()
  }
})

test('the concept titles are the notes\' own, and current', async () => {
  const { titlesModule } = await import('../tools/content-index/build.mjs')
  assert.equal(
    readFileSync(join(ROOT, 'src/concept-titles.ts'), 'utf8'), titlesModule(),
    'src/concept-titles.ts is stale — run `npm run content:index`',
  )
})

test('the text search reads is current, and has every note', async () => {
  const { searchNotesText } = await import('../tools/content-index/build.mjs')
  const onDisk = readFileSync(join(ROOT, 'public/content/search.json'), 'utf8')
  assert.ok(onDisk === searchNotesText(), 'public/content/search.json is stale — run `npm run content:index`')
  const { CONCEPT_TITLES } = await import('../src/concept-titles.ts')
  const { notes } = JSON.parse(onDisk) as { notes: Record<string, string> }
  assert.deepEqual(Object.keys(notes), Object.keys(CONCEPT_TITLES))
  for (const [key, text] of Object.entries(notes)) assert.ok(text.length > 200, `${key} has almost no text`)
})

test('the content index is served, and is current', async () => {
  // Generated files rot. The floor reads this instead of every concept's
  // markdown, so a stale index means missing wires with nothing to notice it.
  const { indexText, searchIndexText } = await import('../tools/content-index/build.mjs')
  const onDisk = readFileSync(join(ROOT, 'public/content/index.json'), 'utf8')
  assert.equal(onDisk, indexText(), 'public/content/index.json is stale — run `npm run content:index`')

  assert.ok(
    readFileSync(join(ROOT, 'public/content/search-index.json'), 'utf8') === searchIndexText(),
    'public/content/search-index.json is stale — run `npm run content:index`',
  )

  const index = JSON.parse(onDisk) as { version: number; edges: [string, string][]; halls: { id: string }[] }
  assert.equal(index.version, 1)
  assert.ok(index.edges.length > 10, `expected a populated index, got ${index.edges.length} edges`)
  // Every endpoint must exist, or the floor silently loses a wire.
  const catalog = JSON.parse(readFileSync(join(CONTENT, 'catalog.json'), 'utf8')) as {
    packs: { path: string }[]
  }
  const known = new Set<string>()
  assert.equal(index.halls.length, catalog.packs.length)
  for (const [i, ref] of catalog.packs.entries()) {
    const meta = JSON.parse(readFileSync(join(CONTENT, ref.path, 'folio.json'), 'utf8')) as {
      id: string; concepts: string[]
    }
    // A page may show a hall from either, so they must say the same.
    for (const [key, value] of Object.entries(index.halls[i])) assert.deepEqual(value, meta[key as 'id'], `${ref.path}: ${key}`)
    for (const c of meta.concepts) known.add(`${meta.id}::${c}`)
  }
  for (const [a, b] of index.edges) {
    assert.ok(known.has(a), `index edge references unknown concept ${a}`)
    assert.ok(known.has(b), `index edge references unknown concept ${b}`)
  }
})

test('the linter refuses a dead in-app link', async () => {
  const { lintCrossLinks } = await import('../tools/lint/referential.ts')
  const concepts = new Set(['p1::alive'])
  const sessions = new Set(['p1::real-session'])
  const issues = lintCrossLinks(
    [
      { file: 'p1/concepts/a.md', text: 'see [ok](#/pack/p1/concept/alive)' },
      { file: 'p1/concepts/b.md', text: 'see [gone](#/pack/p1/concept/removed)' },
      { file: 'p1/sessions/s.json', text: 'see [gone](#/pack/p1/session/never-existed)' },
      { file: 'p1/concepts/c.md', text: 'see [other pack](#/pack/ghost-pack/concept/x)' },
    ],
    concepts,
    sessions,
  )
  assert.equal(issues.length, 3, `expected three dead links, got ${issues.map((i) => i.message)}`)
  assert.ok(issues.every((i) => i.level === 'error'))
  assert.match(issues[0].message, /removed/)
  assert.match(issues[1].message, /never-existed/)
  assert.match(issues[2].message, /ghost-pack/)
})

test('the service worker carries the placeholder the stamper rewrites', () => {
  // The stamp is applied at build time by matching this exact line. If sw.js
  // is edited and the line drifts, the build fails loudly — but failing here
  // names the cause in a second instead of in a deploy.
  const sw = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
  assert.match(sw, /const VERSION = 'folio-sw-v1'/, 'tools/stamp-sw.mjs matches this line exactly')
  assert.match(sw, /k !== VERSION/, 'activate must still drop caches that are not the current version')
})

test('stamping is a function of the built content, and refuses when it cannot stamp', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const dir = mkdtempSync(join(tmpdir(), 'folio-sw-'))
  const stamp = () => {
    const res = spawnSync(process.execPath, [join(ROOT, 'tools/stamp-sw.mjs'), dir], { encoding: 'utf8' })
    return { code: res.status, out: `${res.stdout}${res.stderr}` }
  }
  const version = () => /folio-sw-[0-9a-f]+|folio-sw-v1/.exec(readFileSync(join(dir, 'sw.js'), 'utf8'))?.[0]
  try {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const fresh = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
    writeFileSync(join(dir, 'sw.js'), fresh)
    writeFileSync(join(dir, 'index.html'), '<!doctype html><html></html>')
    writeFileSync(join(dir, 'assets/app.js'), 'console.log(1)')

    assert.equal(stamp().code, 0, 'a fresh worker stamps')
    const first = version()
    assert.match(first ?? '', /folio-sw-[0-9a-f]{12}/, 'the placeholder is replaced by a digest')

    // Same bytes, fresh worker → same stamp. A clock-based version could not
    // promise this, and then every build would look like a content change.
    writeFileSync(join(dir, 'sw.js'), fresh)
    stamp()
    assert.equal(version(), first, 'identical content stamps identically')

    // Different bytes → different stamp, which is what makes activate drop
    // the old cache.
    writeFileSync(join(dir, 'sw.js'), fresh)
    writeFileSync(join(dir, 'assets/app.js'), 'console.log(2)')
    stamp()
    assert.notEqual(version(), first, 'changed content must change the stamp')

    // Already stamped: refuse rather than silently ship an unstamped worker.
    const again = stamp()
    assert.equal(again.code, 1, 're-stamping must fail')
    assert.match(again.out, /could not find/, 'and must say why')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/* --------------------------------------------------------- repo records --- */

test('no spec file is empty, and each has a title', () => {
  // This is the gate that was missing: specs/010 and specs/013 tasks.md sat at
  // zero bytes in main through three PRs because nothing asserted otherwise.
  const specsDir = join(ROOT, 'specs')
  const offenders: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) { walk(full); continue }
      if (!entry.endsWith('.md')) continue
      const text = readFileSync(full, 'utf8')
      const rel = full.slice(specsDir.length + 1)
      if (!text.trim()) offenders.push(`${rel}: empty`)
      else if (!/^#\s+\S/m.test(text)) offenders.push(`${rel}: no '# ' title`)
    }
  }
  walk(specsDir)
  assert.deepEqual(offenders, [], `spec files in a bad state:\n${offenders.join('\n')}`)
})

test('a feature spec is either not started, or fully furnished', () => {
  // Not "every directory has all three": spec 001 is deliberately spec-only,
  // drafted and then blocked on source notes that do not exist yet. Writing
  // the spec and stopping is the correct state for blocked work.
  //
  // The defect worth catching is the HALF-furnished directory — a plan with no
  // tasks, or tasks with no plan — which means someone started and dropped it.
  const specsDir = join(ROOT, 'specs')
  const problems: string[] = []
  for (const entry of readdirSync(specsDir)) {
    if (!/^\d{3}-/.test(entry)) continue
    const has = (f: string) => existsSync(join(specsDir, entry, f))
    if (!has('spec.md')) problems.push(`${entry}: no spec.md`)
    if (has('plan.md') !== has('tasks.md')) {
      problems.push(`${entry}: has ${has('plan.md') ? 'plan' : 'tasks'} but not the other`)
    }
  }
  assert.deepEqual(problems, [], `feature specs in a half-state:\n${problems.join('\n')}`)
})

test('the linter refuses a repeated concept, a repeated conceptId and a shared session id (specs/016)', async () => {
  const { lintPack } = await import('../tools/lint/referential.ts')
  const session = (id: string, conceptIds: string[]) => ({
    id, title: id, kind: 'quiz', conceptIds,
    questions: [{ id: 'q1', prompt: 'p', choices: ['a', 'b'], answerIndex: 0, explanation: 'e' }],
  })
  const issues = lintPack({
    packId: 'p',
    meta: { concepts: ['a', 'b', 'a'], sessions: ['01-x.json', '02-x.json'] },
    conceptSlugs: ['a', 'b'],
    sessionFiles: ['01-x.json', '02-x.json'],
    sessions: [
      { file: '01-x.json', data: session('x', ['a', 'a']) },
      { file: '02-x.json', data: session('x', ['b']) },
    ],
  } as never)
  const errors = issues.filter((i) => i.level === 'error').map((i) => i.message)
  assert.ok(errors.some((m) => /concept "a" is listed twice/.test(m)), `repeated concept: ${errors}`)
  assert.ok(errors.some((m) => /conceptId "a" is listed twice/.test(m)), `repeated conceptId: ${errors}`)
  assert.ok(errors.some((m) => /session id "x" is used by 01-x\.json and 02-x\.json/.test(m)), `shared id: ${errors}`)
})
