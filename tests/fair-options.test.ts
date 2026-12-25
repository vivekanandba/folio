// The check that a question cannot be answered by the length of its options
// (specs/046-fair-options). Small sets with lengths that can be counted by eye.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FAIR_OPTIONS_BLOCK, measureOptions, optionMisses, optionQuestions, optionReport, shownLength } from '../tools/lint/options.ts'
import type { OptionQuestion } from '../tools/lint/options.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** One question from the lengths of its options, the correct one first. */
const q = (...lengths: number[]): OptionQuestion =>
  ({ kind: 'quiz', choices: lengths.map((n) => 'x'.repeat(n)), answerIndex: 0, tagged: true })
const times = (n: number, one: OptionQuestion): OptionQuestion[] => Array.from({ length: n }, () => one)

test('length is what the reader sees: markdown marks do not count', () => {
  assert.equal(shownLength('plain'), 5)
  assert.equal(shownLength('**bold** and *slanted*'), 'bold and slanted'.length)
  assert.equal(shownLength('`code`'), 4)
  assert.equal(shownLength('[a note](#/pack/x/concept/y)'), 'a note'.length)
  assert.equal(shownLength('2 * 3 * 4'), 9, 'a multiplication is not emphasis')
  assert.equal(shownLength('🙂'), 1)
})

test('longest and shortest count only when no other option ties', () => {
  const m = measureOptions([q(9, 5, 5, 5), q(9, 9, 5, 5), q(3, 5, 5, 5), q(3, 3, 5, 5), q(5, 4, 5, 6)])
  assert.deepEqual([m.questions, m.longest, m.shortest], [5, 1, 1])
})

test('the ratio is the mean of the questions, not of all their characters', () => {
  assert.equal(measureOptions([q(10, 10, 10, 10), q(4, 1, 2, 3)]).ratio, 1.5)
})

test('the correct option is found by answerIndex, wherever it stands', () => {
  const m = measureOptions([{ ...q(5, 5, 9, 5), answerIndex: 2 }])
  assert.deepEqual([m.longest, m.ratio], [1, 9 / 5])
})

test('35% is allowed and one question more is not', () => {
  const plain = q(5, 4, 5, 6)
  const long = q(6, 5, 5, 5)
  const short = q(5, 6, 6, 6)
  assert.deepEqual(optionMisses(measureOptions([...times(7, long), ...times(13, plain)])), [])
  assert.deepEqual(optionMisses(measureOptions([...times(8, long), ...times(12, plain)])), ['the correct option is too often the longest'])
  assert.deepEqual(optionMisses(measureOptions([...times(7, short), ...times(13, plain)])), [])
  assert.deepEqual(optionMisses(measureOptions([...times(8, short), ...times(12, plain)])), ['the correct option is too often the shortest'])
})

test('the average length has two limits, and both belong to the range', () => {
  // Another option ties, so only the ratio can miss.
  const at = (right: number, ...wrong: number[]) => optionMisses(measureOptions([q(right, ...wrong)]))
  assert.deepEqual(at(5, 5, 3), [], '1.25')
  assert.deepEqual(at(6, 6, 3), ['the correct options are too long'])
  assert.deepEqual(at(4, 4, 6), [], '0.8')
  assert.deepEqual(at(3, 3, 6), ['the correct options are too short'])
})

test('a quiz question must say what it tests; a detective is one question, and the pack check reads the list of its session', () => {
  const quiz = { kind: 'quiz', conceptIds: ['a'], questions: [
    { choices: ['aa', 'bb'], answerIndex: 0, conceptIds: ['a'] },
    { choices: ['aa', 'bb'], answerIndex: 0 },
  ] }
  const m = measureOptions(optionQuestions(quiz))
  assert.equal(m.untagged, 1)
  assert.deepEqual(optionMisses(m), ['quiz questions without conceptIds'])
  const detective = { kind: 'detective', choices: ['aa', 'bb'], answerIndex: 1 }
  assert.equal(measureOptions(optionQuestions(detective)).untagged, 0)
})

test('other kinds and broken questions are left to the other checks', () => {
  assert.deepEqual(optionQuestions({ kind: 'lab', choices: ['a', 'b'], answerIndex: 0 }), [])
  assert.deepEqual(optionQuestions({ kind: 'quiz' }), [])
  assert.deepEqual(optionQuestions({ kind: 'quiz', questions: [
    null, {}, { choices: ['a'], answerIndex: 0 }, { choices: ['a', 'b'], answerIndex: 9 }, { choices: ['a', ''], answerIndex: 0 },
  ] }), [])
})

/* ------------------------------------------------- packs, and the command --- */

const FAIR = { prompt: 'q', choices: ['four', 'five!', 'six'], answerIndex: 0, conceptIds: ['c'] }
const GIVEAWAY = { prompt: 'q', choices: ['No', 'The one that says a great deal more', 'Neither'], answerIndex: 1 }
const quizOf = (question: object) => ({ id: 's', kind: 'quiz', title: 'S', conceptIds: ['c'], questions: [question, question] })
const packOf = (packId: string, data: object) => ({ packId, meta: {}, conceptSlugs: [], sessionFiles: [], sessions: [{ file: 's.json', data }] })

test('the report names the pack that misses, beside the kinds and the whole', () => {
  const { lines, issues } = optionReport([packOf('good', quizOf(FAIR)), packOf('bad', quizOf(GIVEAWAY))])
  assert.deepEqual(lines.map((l) => l.replace(/:.*/, '')), ['MISS  quiz', 'MISS  overall', 'ok    good', 'MISS  bad'])
  assert.match(lines[3], /longest 2\/2, shortest 0\/2, length ×7\.78, untagged 2/)
  assert.ok(issues.every((i) => i.level === 'error'))
  assert.ok(issues.some((i) => i.file.endsWith('bad') && /longest/.test(i.message)))
  assert.ok(!issues.some((i) => i.file.endsWith('good')))
})

test('a planted bad set shows in the lint output, and fails the build only when the check blocks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-fair-'))
  try {
    const pack = join(dir, 'packs/planted')
    mkdirSync(join(pack, 'sessions'), { recursive: true })
    mkdirSync(join(pack, 'concepts'), { recursive: true })
    writeFileSync(join(dir, 'catalog.json'), JSON.stringify({ packs: [{ id: 'planted', path: 'packs/planted' }], floors: [{ id: 'f', name: 'F', about: 'A.', halls: ['planted'] }] }))
    writeFileSync(join(pack, 'folio.json'), JSON.stringify({
      id: 'planted', title: 'Planted', subject: 's', source: 's', concepts: ['c'], sessions: ['s.json'],
    }))
    writeFileSync(join(pack, 'concepts/c.md'), '# C\n')
    writeFileSync(join(pack, 'sessions/s.json'), JSON.stringify(quizOf(GIVEAWAY)))
    const { code, out } = await new Promise<{ code: number; out: string }>((done) => {
      execFile(process.execPath, ['--experimental-strip-types', join(ROOT, 'tools/lint/cli.ts'), '--content', dir],
        (err, stdout, stderr) => done({ code: err ? Number(err.code) : 0, out: `${stdout}${stderr}` }))
    })
    assert.match(out, /MISS {2}planted: longest 2\/2/)
    assert.equal(code, FAIR_OPTIONS_BLOCK ? 1 : 0, out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the packs that were rewritten stay fair', () => {
  for (const id of ['ai-agent-ready-web-2026', 'sysarch-data-2026']) {
    const dir = join(ROOT, 'public/content/packs', id, 'sessions')
    const questions = readdirSync(dir).flatMap((f) => optionQuestions(JSON.parse(readFileSync(join(dir, f), 'utf8'))))
    assert.ok(questions.length >= 9, `${id}: too few questions found`)
    for (const kind of ['quiz', 'detective'] as const) {
      assert.deepEqual(optionMisses(measureOptions(questions.filter((x) => x.kind === kind))), [], `${id}, ${kind}`)
    }
  }
})
