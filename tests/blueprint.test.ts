import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { connectivityAvailability, evalRule, shortestHops, type BpNode, type Edge } from '../src/sessions/blueprint-rules.ts'

const N = (uid: number, part: string): BpNode => ({ uid, part, label: part, fixed: false })

function loadRules(rel: string) {
  return JSON.parse(readFileSync(new URL(`../public/content/packs/${rel}`, import.meta.url), 'utf8'))
}

function passCount(session: { rules: Parameters<typeof evalRule>[0][] }, nodes: BpNode[], edges: Edge[]) {
  return session.rules.map((r) => evalRule(r, nodes, edges)).filter((r) => r.ok).length
}

/* Every shipped blueprint must be winnable, and its designed traps must fail. */

/**
 * For a board whose briefing describes ONE structure: the intended wiring
 * passes, every other wire is refused, every wire is needed, and no part can be
 * placed twice (a spare could meet a rule on behalf of the working one).
 * PR #89 needed three review rounds to learn those four, so they come together.
 */
function onlyThisWins(rel: string, parts: string[], wires: [string, string][]) {
  const s = loadRules(rel)
  assert.deepEqual(new Set(s.parts.map((p: { id: string }) => p.id)), new Set(parts), 'every part is used')
  for (const p of s.parts) assert.ok(p.fixed || p.max === 1, `${p.id} can only be placed once`)
  const nodes = parts.map((p, i) => N(i + 1, p))
  const at = (p: string) => parts.indexOf(p) + 1
  const edges = wires.map(([a, b]): Edge => [at(a), at(b)])
  assert.ok(edges.flat().every((n) => n > 0), 'wires name real parts')
  assert.equal(passCount(s, nodes, edges), s.rules.length, 'the intended wiring passes')
  const has = new Set(edges.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`))
  for (let a = 1; a <= parts.length; a++) {
    for (let b = a + 1; b <= parts.length; b++) {
      if (has.has(`${a}-${b}`)) continue
      assert.ok(passCount(s, nodes, [...edges, [a, b]]) < s.rules.length, `${parts[a - 1]}–${parts[b - 1]} is refused`)
    }
  }
  for (const e of edges) {
    assert.ok(passCount(s, nodes, edges.filter((x) => x !== e)) < s.rules.length, `${parts[e[0] - 1]}–${parts[e[1] - 1]} is needed`)
  }
}

test('sysarch fault-tolerant blueprint: solution passes, traps fail', () => {
  const s = loadRules('sysarch-lss-2026/sessions/15-fault-tolerant-blueprint.json')
  const nodes = [N(1, 'client'), N(2, 'lb'), N(7, 'lb'), N(3, 'app'), N(4, 'app'), N(5, 'db'), N(6, 'db')]
  const solution: Edge[] = [[1, 2], [1, 7], [2, 3], [2, 4], [7, 3], [7, 4], [3, 5], [3, 6], [4, 5], [4, 6]]
  assert.equal(passCount(s, nodes, solution), s.rules.length, 'intended solution wins')

  // single LB is a SPOF the inspector must flag
  const oneLb = [N(1, 'client'), N(2, 'lb'), N(3, 'app'), N(4, 'app'), N(5, 'db'), N(6, 'db')]
  const oneLbEdges: Edge[] = [[1, 2], [2, 3], [2, 4], [3, 5], [3, 6], [4, 5], [4, 6]]
  const kill = s.rules.findIndex((r: { rule: string }) => r.rule === 'survivesKill')
  const res = evalRule(s.rules[kill], oneLb, oneLbEdges)
  assert.equal(res.ok, false, 'one LB fails the kill test')
  assert.deepEqual(res.offenders, [2], 'the LB is named as the SPOF')

  // wiring client straight to db is caught
  const cheat: Edge[] = [...solution, [1, 5]]
  assert.ok(passCount(s, nodes, cheat) < s.rules.length, 'client→db shortcut is rejected')
})

test('api-edge blueprint: REST at the boundary, gRPC inside', () => {
  const s = loadRules('sysarch-lss-2026/sessions/16-api-edge-blueprint.json')
  const nodes = [N(1, 'public-client'), N(2, 'rest-gateway'), N(3, 'orders-svc'), N(4, 'payments-svc')]
  assert.equal(passCount(s, nodes, [[1, 2], [2, 3], [3, 4]]), s.rules.length)
  // exposing an internal service to the public fails
  assert.ok(passCount(s, nodes, [[1, 2], [1, 3], [2, 3], [3, 4]]) < s.rules.length)
})

test('four-pillar blueprint: plan structure holds, emergency≠goal money', () => {
  const s = loadRules('finance-mfi-2026-07/sessions/18-four-pillar-blueprint.json')
  const nodes = [N(1, 'income'), N(2, 'protection'), N(3, 'emergency'), N(4, 'sip'), N(5, 'goal')]
  assert.equal(passCount(s, nodes, [[1, 2], [1, 3], [1, 4], [4, 5]]), s.rules.length)
  assert.ok(passCount(s, nodes, [[1, 2], [1, 3], [1, 4], [4, 5], [3, 5]]) < s.rules.length, 'emergency→goal wire refused')
})

test('compounder blueprint: the loop wins, trap parts lose', () => {
  const s = loadRules('equity-wi-2026-07/sessions/07-compounder-blueprint.json')
  const nodes = [N(1, 'profits'), N(2, 'reinvest'), N(3, 'moat'), N(4, 'earnings')]
  const loop: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 1]]
  assert.equal(passCount(s, nodes, loop), s.rules.length)
  assert.ok(passCount(s, [...nodes, N(5, 'unrelated')], loop) < s.rules.length, 'placing a trap part fails inspection')
})

test('SDD workflow blueprint: the pipeline wins, the vibe-coding wire fails', () => {
  const s = loadRules('ai-sdd-2026/sessions/05-sdd-blueprint.json')
  const nodes = [N(1, 'intent'), N(2, 'constitution'), N(3, 'spec'), N(4, 'implement'), N(5, 'validate'), N(6, 'merge')]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'the disciplined pipeline passes')
  // intent wired straight to implementation IS vibe coding — must fail
  const vibe: Edge[] = [...chain, [1, 4]]
  const noDirect = s.rules.findIndex((r: { rule: string }) => r.rule === 'noDirect')
  assert.equal(evalRule(s.rules[noDirect], nodes, vibe).ok, false, 'vibe-coding wire refused')
  // skipping the spec entirely also fails (constitution wired to implement)
  const skipSpec: Edge[] = [[1, 2], [2, 4], [4, 5], [5, 6]]
  assert.ok(passCount(s, nodes, skipSpec) < s.rules.length, 'skipping the feature spec fails')
})

test('media-agent blueprint: pipeline wins, ungrounded/unevaluated wires fail', () => {
  const s = loadRules('ai-media-agents-2026/sessions/08-media-agent-blueprint.json')
  const nodes = [N(1, 'request'), N(2, 'brand'), N(3, 'concepts'), N(4, 'generate'), N(5, 'evaluate'), N(6, 'deliver')]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'the disciplined pipeline passes')
  // request wired straight to the renderer = ungrounded generation
  assert.ok(passCount(s, nodes, [...chain, [1, 4]]) < s.rules.length, 'ungrounded generation refused')
  // generate wired straight to the deliverable = shipping unevaluated
  assert.ok(passCount(s, nodes, [...chain, [4, 6]]) < s.rules.length, 'unevaluated delivery refused')
})

test('MCP ecosystem blueprint: chain wins, glue and protocol-bypass wires fail', () => {
  const s = loadRules('ai-mcp-2026/sessions/05-mcp-blueprint.json')
  const nodes = [N(1, 'host'), N(2, 'client'), N(3, 'server'), N(4, 'tool'), N(5, 'data')]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'the M+N chain passes')
  // host hardwired to data = the M\u00d7N glue MCP exists to kill
  assert.ok(passCount(s, nodes, [...chain, [1, 5]]) < s.rules.length, 'bespoke host\u2192data glue refused')
  // client reaching around the server to a tool = protocol bypass
  assert.ok(passCount(s, nodes, [...chain, [2, 4]]) < s.rules.length, 'client\u2192tool bypass refused')
})

test('agentic blueprint: guarded chain wins, unguarded and agent-less wires fail', () => {
  const s = loadRules('ai-agentic-engg-2026/sessions/05-agentic-blueprint.json')
  const nodes = [N(1, 'goal'), N(2, 'agent'), N(3, 'tools'), N(4, 'guardrail'), N(5, 'output')]
  const chain: Edge[] = [[1, 2], [2, 3], [2, 4], [4, 5]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'the guarded pipeline passes')
  assert.ok(passCount(s, nodes, [...chain, [2, 5]]) < s.rules.length, 'unguarded agent\u2192output refused')
  assert.ok(passCount(s, nodes, [...chain, [1, 3]]) < s.rules.length, 'goal\u2192tools (nobody decided) refused')
})

test('claude-code blueprint: disciplined session wins, shortcut wires fail', () => {
  const s = loadRules('ai-claude-code-2026/sessions/06-cc-blueprint.json')
  const nodes = [N(1, 'task'), N(2, 'plan'), N(3, 'implement'), N(4, 'verify'), N(5, 'commit')]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'plan\u2192implement\u2192verify\u2192commit passes')
  assert.ok(passCount(s, nodes, [...chain, [1, 3]]) < s.rules.length, 'planless YOLO refused')
  assert.ok(passCount(s, nodes, [...chain, [3, 5]]) < s.rules.length, 'unverified commit refused')
})

/* Pure graph helpers */

test('recoverable-chain blueprint: the injective chain wins, both many-to-one traps fail', () => {
  const s = loadRules('math-xii-2026/sessions/19-recoverable-chain-blueprint.json')
  const nodes = [N(1, 'angle'), N(2, 'resolver'), N(3, 'restrict'), N(4, 'adc'), N(5, 'solver')]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'θ → resolver → restriction → digitiser → solver wins')

  // periodicity trap: an unrestricted resolver reading reaching the log is many-to-one
  assert.ok(passCount(s, nodes, [...chain, [2, 4]]) < s.rules.length, 'resolver→adc shortcut is rejected')

  // saturation trap: a clamp anywhere on the board destroys injectivity for good
  assert.ok(passCount(s, [...nodes, N(6, 'clamp')], chain) < s.rules.length, 'placing the saturating stage fails inspection')
})

test('mission-loop blueprint: the pipeline wins, both shortcuts fail', () => {
  const s = loadRules('math-xii-space-2026/sessions/15-mission-blueprint.json')
  const nodes = [
    N(1, 'mission'), N(2, 'allocate'), N(3, 'integrate'),
    N(4, 'orient'), N(5, 'fuse'), N(6, 'commit'),
  ]
  const chain: Edge[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
  assert.equal(passCount(s, nodes, chain), s.rules.length, 'the four-engine pipeline wins')

  // An allocation is optimal under its constraints, not a measured outcome.
  assert.ok(passCount(s, nodes, [...chain, [2, 6]]) < s.rules.length, 'allocate→commit is refused')
  // A prediction is not a confirmation.
  assert.ok(passCount(s, nodes, [...chain, [4, 6]]) < s.rules.length, 'orient→commit is refused')
})

test('video-site edge blueprint: the described front wins; every other wire and any loose gateway fails', () => {
  const s = loadRules('sysarch-data-2026/sessions/07-edge-blueprint.json')
  const nodes = [
    N(1, 'user'), N(2, 'gslb'), N(3, 'lb'), N(4, 'gateway'), N(5, 'gateway'),
    N(6, 'service'), N(7, 'broker'), N(8, 'encoder'), N(9, 'cdn'),
  ]
  const wires: Edge[] = [[1, 2], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [6, 7], [7, 8], [1, 9]]
  assert.equal(passCount(s, nodes, wires), s.rules.length)
  // Every wire that is not in the solution, one at a time.
  const has = new Set(wires.map(([a, b]) => `${a}-${b}`))
  let tried = 0
  for (let a = 1; a <= 9; a++) {
    for (let b = a + 1; b <= 9; b++) {
      if (has.has(`${a}-${b}`)) continue
      tried += 1
      assert.ok(passCount(s, nodes, [...wires, [a, b]]) < s.rules.length, `${nodes[a - 1].part}-${nodes[b - 1].part} is refused`)
    }
  }
  assert.equal(tried, 36 - wires.length)
  // One of everything but the gateways, so no second box can meet a rule on
  // behalf of the first (PR #89, round 3).
  for (const part of s.parts) assert.ok(part.fixed || part.id === 'gateway' || part.max === 1, `${part.id} is unique`)
  // And no wire of the solution can be left out.
  for (const w of wires) {
    assert.ok(passCount(s, nodes, wires.filter((x) => x !== w)) < s.rules.length, `${w.join('-')} is needed`)
  }
  assert.ok(passCount(s, nodes.filter((n) => n.uid !== 5), wires.filter(([a, b]) => a !== 5 && b !== 5)) < s.rules.length, 'one gateway is refused')
})

test('eachConnected wants every instance wired, onlyWires refuses what is not listed', () => {
  const nodes = [N(1, 'a'), N(2, 'a'), N(3, 'b'), N(4, 'c')]
  const each = { rule: 'eachConnected', a: 'a', b: 'b', label: '' } as const
  assert.deepEqual(evalRule(each, nodes, [[1, 3]]), { ok: false, offenders: [2] })
  assert.equal(evalRule(each, nodes, [[1, 3], [3, 2]]).ok, true)
  assert.equal(evalRule(each, [N(3, 'b')], []).ok, false, 'none placed is not "all wired"')
  const only = { rule: 'onlyWires', pairs: [['a', 'b']] as [string, string][], label: '' } as const
  assert.equal(evalRule(only, nodes, [[3, 1]]).ok, true, 'direction does not matter')
  assert.deepEqual(evalRule(only, nodes, [[1, 3], [4, 2]]), { ok: false, offenders: [4, 2] })
  assert.equal(evalRule(only, nodes, [[1, 2]]).ok, false, 'two of a kind need a pair too')
})

test('lambda blueprint: both roads win, and every refused wire fails', () => {
  const s = loadRules('sysarch-streams-2026/sessions/10-lambda-blueprint.json')
  const nodes = ['events', 'raw', 'batch', 'bviews', 'broker', 'speed', 'sviews', 'serving', 'dash'].map((p, i) => N(i + 1, p))
  const wires: Edge[] = [[1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [4, 8], [7, 8], [8, 9]]
  assert.equal(passCount(s, nodes, wires), s.rules.length)
  for (const bad of [[9, 7], [9, 4], [6, 4]] as Edge[]) {
    assert.equal(passCount(s, nodes, [...wires, bad]), s.rules.length - 2, `wire ${bad.join('-')} is refused by name and by the allow-list`)
  }
  // One road only is not a lambda architecture.
  assert.ok(passCount(s, nodes, wires.filter(([a, b]) => !(a === 1 && b === 5))) < s.rules.length)
})

test('filings blueprint: honest relationships win; a shortcut or a loose node fails', () => {
  const s = loadRules('ai-rag-2026/sessions/13-sec-blueprint.json')
  const nodes = [N(1, 'chunk'), N(2, 'chunk'), N(3, 'form'), N(4, 'company'), N(5, 'manager'), N(6, 'manager')]
  const wires: Edge[] = [[1, 3], [2, 3], [4, 3], [5, 4], [6, 4]]
  assert.equal(passCount(s, nodes, wires), s.rules.length)
  assert.equal(passCount(s, nodes, [...wires, [1, 2]]), s.rules.length, 'NEXT between chunks is allowed')
  for (const bad of [[1, 5], [1, 4], [3, 5], [5, 6]] as Edge[]) {
    assert.ok(passCount(s, nodes, [...wires, bad]) < s.rules.length, `wire ${bad.join('-')} is refused`)
  }
  for (const w of wires) {
    assert.ok(passCount(s, nodes, wires.filter((x) => x !== w)) < s.rules.length, `wire ${w.join('-')} is needed`)
  }
})

test('triage blueprint: the sorted flow wins; deciding without comparing fails', () => {
  const s = loadRules('ai-fast-inf-2026/sessions/10-triage-blueprint.json')
  const nodes = ['signal', 'classify', 'memory', 'extract', 'compare', 'decide', 'log'].map((p, i) => N(i + 1, p))
  const wires: Edge[] = [[1, 2], [2, 7], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]
  assert.equal(passCount(s, nodes, wires), s.rules.length)
  for (const bad of [[2, 6], [1, 7], [4, 6], [1, 6]] as Edge[]) {
    assert.ok(passCount(s, nodes, [...wires, bad]) < s.rules.length, `wire ${bad.join('-')} is refused`)
  }
  for (const w of wires) {
    assert.ok(passCount(s, nodes, wires.filter((x) => x !== w)) < s.rules.length, `wire ${w.join('-')} is needed`)
  }
  for (const part of s.parts) assert.ok(part.fixed || part.max === 1, `${part.id} is unique`)
})

test('two-agent voice blueprint: the described design is the only one that passes', () => {
  const s = loadRules('ai-voice-2026/sessions/09-concierge-blueprint.json')
  const nodes = ['caller', 'voice', 'agent', 'kb', 'orders', 'log', 'evals'].map((p, i) => N(i + 1, p))
  const wires: Edge[] = [[1, 2], [2, 3], [3, 4], [3, 5], [2, 6], [6, 7]]
  assert.equal(passCount(s, nodes, wires), s.rules.length)
  const has = new Set(wires.map(([a, b]) => `${a}-${b}`))
  for (let a = 1; a <= 7; a++) {
    for (let b = a + 1; b <= 7; b++) {
      if (!has.has(`${a}-${b}`)) assert.ok(passCount(s, nodes, [...wires, [a, b]]) < s.rules.length, `${a}-${b} is refused`)
    }
  }
  for (const w of wires) {
    assert.ok(passCount(s, nodes, wires.filter((x) => x !== w)) < s.rules.length, `wire ${w.join('-')} is needed`)
  }
  for (const part of s.parts) assert.ok(part.fixed || part.max === 1, `${part.id} is unique`)
})

test('feedback-analyser blueprint: helpers need the method, and only the main agent reports', () => {
  onlyThisWins('ai-agent-skills-2026/sessions/08-insight-blueprint.json',
    ['main', 'skill', 'interviews', 'surveys', 'drive', 'report'],
    [['main', 'skill'], ['main', 'interviews'], ['main', 'surveys'], ['interviews', 'drive'], ['surveys', 'drive'],
      ['interviews', 'skill'], ['surveys', 'skill'], ['main', 'report']])
})

test('shared to-do blueprint: changes go through the app, deletion through a confirmation', () => {
  onlyThisWins('ai-gen-ui-2026/sessions/09-canvas-blueprint.json',
    ['user', 'app', 'stream', 'agent', 'list', 'confirm', 'delete'],
    [['user', 'app'], ['app', 'list'], ['app', 'stream'], ['stream', 'agent'], ['app', 'confirm'], ['confirm', 'delete']])
})

test('chat-table blueprint: facts are checked, and the assistant never touches the table', () => {
  onlyThisWins('ai-tool-use-2026/sessions/08-chat-table-blueprint.json',
    ['chats', 'extract', 'check', 'table', 'queries', 'assistant', 'manager'],
    [['chats', 'extract'], ['extract', 'check'], ['check', 'table'], ['table', 'queries'], ['queries', 'assistant'], ['assistant', 'manager']])
})

test('private-round blueprint: the server sees one noised sum and nothing else', () => {
  onlyThisWins('ai-federated-2026/sessions/08-private-round-blueprint.json',
    ['ra', 'rb', 'rc', 'ca', 'cb', 'cc', 'agg', 'noise', 'server'],
    [['ra', 'ca'], ['rb', 'cb'], ['rc', 'cc'], ['ca', 'agg'], ['cb', 'agg'], ['cc', 'agg'], ['agg', 'noise'], ['noise', 'server']])
})

test('agent checkout blueprint: only a confirmed purchase reaches the payment', () => {
  onlyThisWins('ai-agent-ready-web-2026/sessions/09-checkout-blueprint.json',
    ['user', 'agent', 'tools', 'identity', 'grant', 'screen', 'pay'],
    [['user', 'agent'], ['agent', 'tools'], ['tools', 'identity'], ['tools', 'grant'], ['tools', 'screen'], ['user', 'screen'], ['screen', 'pay']])
})

test('code-agent sandbox blueprint: the sandbox reaches a copy and nothing else', () => {
  onlyThisWins('ai-agents-control-2026/sessions/08-sandbox-blueprint.json',
    ['user', 'agent', 'sandbox', 'copy', 'export', 'db', 'key', 'record'],
    [['user', 'agent'], ['agent', 'key'], ['agent', 'sandbox'], ['sandbox', 'copy'], ['export', 'copy'], ['db', 'export'], ['agent', 'record']])
})

test('the learning blueprint: only the described wiring wins, and no wire is spare', () => {
  onlyThisWins('ai-agents-improve-2026/sessions/10-learning-blueprint.json',
    ['agent', 'rules', 'traces', 'analyst', 'proposal', 'person'],
    [['agent', 'rules'], ['agent', 'traces'], ['traces', 'analyst'], ['analyst', 'proposal'], ['proposal', 'person'], ['person', 'rules']])
})

test('messenger, approval and data-agent blueprints: only the described wiring wins', () => {
  onlyThisWins('sysarch-cases-2026/sessions/08-messenger-blueprint.json',
    ['ravi', 'asha', 'a', 'b', 'store', 'broker', 'reg'],
    [['ravi', 'a'], ['asha', 'b'], ['a', 'store'], ['a', 'broker'], ['broker', 'b'], ['a', 'reg'], ['b', 'reg'], ['broker', 'reg']])
  onlyThisWins('ai-browser-agents-2026/sessions/09-approval-blueprint.json',
    ['you', 'agent', 'browser', 'sites', 'preview', 'book', 'card'],
    [['you', 'agent'], ['agent', 'browser'], ['browser', 'sites'], ['agent', 'preview'], ['preview', 'you'], ['you', 'book'], ['book', 'card']])
  onlyThisWins('ai-data-agents-2026/sessions/08-data-agent-blueprint.json',
    ['emp', 'agent', 'model', 'runner', 'acct', 'orders', 'sal', 'log'],
    [['emp', 'agent'], ['agent', 'model'], ['agent', 'runner'], ['runner', 'acct'], ['acct', 'orders'], ['runner', 'log']])
})

test('shortestHops + connectivityAvailability behave analytically', () => {
  const nodes = [N(1, 'a'), N(2, 'm'), N(3, 'm'), N(4, 'b')]
  const parallel: Edge[] = [[1, 2], [2, 4], [1, 3], [3, 4]]
  assert.equal(shortestHops(nodes, parallel, 'a', 'b'), 2)
  // two independent middles at 0.99 each: P(path) = 1 - (1-0.99)^2 = 0.9999
  const avail = connectivityAvailability(nodes, parallel, 'a', 'b', 0.99)
  assert.ok(avail != null && Math.abs(avail - 0.9999) < 1e-9)
  // a single middle in series: P = 0.99
  const series: Edge[] = [[1, 2], [2, 4]]
  const availSeries = connectivityAvailability([N(1, 'a'), N(2, 'm'), N(4, 'b')], series, 'a', 'b', 0.99)
  assert.ok(availSeries != null && Math.abs(availSeries - 0.99) < 1e-9)
})
