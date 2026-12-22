import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dailyDrill, drillableConcepts } from '../src/gauntlet/generators.ts'

const concepts = drillableConcepts()

test('at least one drillable concept per pack', () => {
  const packs = new Set(concepts.map((k) => k.split('::')[0]))
  for (const p of ['sysarch-lss-2026', 'sysarch-data-2026', 'sysarch-streams-2026', 'ai-rag-2026', 'ai-fast-inf-2026', 'ai-voice-2026', 'ai-agents-improve-2026', 'ai-device-memory-2026', 'ai-tabular-2026', 'ai-code-review-2026', 'ai-cloud-to-local-2026', 'sysarch-cases-2026', 'ai-browser-agents-2026', 'ai-vllm-inf-2026', 'finance-mfi-2026-07', 'equity-wi-2026-07']) {
    assert.ok(packs.has(p), `${p} has drills`)
  }
})

test('deterministic: same (concept, date) mints the identical drill', () => {
  for (const key of concepts) {
    const [p, c] = key.split('::')
    assert.deepEqual(dailyDrill(p, c, '2026-08-04'), dailyDrill(p, c, '2026-08-04'), key)
  }
})

test('variety: ≥4 distinct prompts per concept over 30 days', () => {
  for (const key of concepts) {
    const [p, c] = key.split('::')
    const prompts = new Set<string>()
    for (let d = 1; d <= 30; d++) prompts.add(dailyDrill(p, c, `2026-08-${String(d).padStart(2, '0')}`)!.prompt)
    assert.ok(prompts.size >= 4, `${key}: ${prompts.size} distinct prompts`)
  }
})

test('every sampled drill is sane: bounded, off-edge, tolerant, substantial', () => {
  let sampled = 0
  for (const key of concepts) {
    const [p, c] = key.split('::')
    for (let d = 1; d <= 28; d++) {
      const dr = dailyDrill(p, c, `2026-07-${String(d).padStart(2, '0')}`)!
      sampled++
      assert.ok(Number.isFinite(dr.answer), `${key} d${d}: finite answer`)
      assert.ok(dr.answer > dr.min && dr.answer < dr.max, `${key} d${d}: answer inside slider`)
      const pos = (dr.answer - dr.min) / (dr.max - dr.min)
      assert.ok(pos < 0.995, `${key} d${d}: not pinned at max (pos ${pos.toFixed(3)})`)
      assert.ok(dr.tolerance > 0 && dr.tolerance <= 1, `${key} d${d}: tolerance`)
      assert.ok(dr.step > 0, `${key} d${d}: step`)
      assert.ok(dr.prompt.length > 20 && dr.debrief.length > 40, `${key} d${d}: text present`)
    }
  }
  assert.ok(sampled >= 200, `broad sample (${sampled})`)
})

test('unknown concepts mint nothing (gauntlet falls back to flashcards)', () => {
  assert.equal(dailyDrill('sysarch-lss-2026', 'api-design', '2026-08-04'), null)
})

/**
 * The answer worked out again from the WORDS of the prompt, the way a learner
 * would. A drill's own code cannot be its witness: changing an answer to three
 * times the right one passed every other test here (PR #90 review).
 */
const FROM_PROMPT: Record<string, (n: number[]) => number> = {
  'rc-read-quorum': ([n, w]) => n - w + 1,
  'rc-lost-writes': ([writes, ms]) => (writes * ms) / 1000,
  'sw-copies': ([size, hop]) => size / hop,
  'sw-split': ([limit]) => 2 * limit,
  'fi-chain': ([calls, ttft, tokens, tps]) => calls * (ttft + tokens / tps),
  'fi-road': ([weights, bandwidth]) => bandwidth / weights,
  'va-silence': ([wait, stt, llm, tts]) => wait + stt + llm + tts,
  'ag-attempts': ([p, tries]) => 100 * (1 - (1 - p / 100) ** tries),
  'dm-fresh': ([half, , days]) => 100 * 0.5 ** (days / half),
  'tb-precision': ([people, cases, recall, wrong]) => (100 * recall * cases) / (recall * cases + wrong * (people - cases)),
  'cr-f1': ([p, r]) => (2 * p * r) / (p + r),
  'cl-fits': ([params, bits]) => (params * bits) / 8,
  'cs-storage': ([millions, mb]) => millions * mb,
  'ba-chain': ([p, steps]) => 100 * (p / 100) ** steps,
  'rag-chunks': ([length, size, overlap]) => 1 + (length - size) / (size - overlap),
  'rag-window-tokens': ([keep, window, perSentence]) => keep * (2 * window + 1) * perSentence,
}

test('the drills listed above follow from the numbers in their prompts', () => {
  const seen = new Set<string>()
  for (const key of concepts) {
    const [p, c] = key.split('::')
    for (let d = 0; d < 200; d++) {
      const dr = dailyDrill(p, c, `day-${d}`)!
      const solve = FROM_PROMPT[dr.id]
      if (!solve) continue
      seen.add(dr.id)
      const numbers = (dr.prompt.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')))
      assert.ok(Math.abs(dr.answer - solve(numbers)) < 1e-9, `${dr.id}: "${dr.prompt}" → ${dr.answer}`)
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(FROM_PROMPT).sort(), 'every listed drill was minted')
})

test('a drill nobody touched earns nothing, on any day', () => {
  // The slider starts at `min` (src/gauntlet/drill.ts); partial credit reaches
  // 2.5 × tolerance. Starting halfway, ten drills sometimes earned
  // credit before anyone moved the slider, three of them full.
  for (const key of concepts) {
    const [p, c] = key.split('::')
    for (let d = 0; d < 400; d++) {
      const dr = dailyDrill(p, c, `day-${d}`)!
      const relErr = Math.abs(dr.min - dr.answer) / Math.abs(dr.answer)
      assert.ok(relErr > dr.tolerance * 2.5, `${dr.id}: untouched at ${dr.min}, answer ${dr.answer}`)
    }
  }
})
