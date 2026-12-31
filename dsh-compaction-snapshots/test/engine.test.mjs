import test from 'node:test'
import assert from 'node:assert/strict'

// Install the same runtime resolver the Host uses before touching the engine.
const { default: SnapshotCompactionEngine } = await import('../engine-plugin.js')
const { __testables } = await import('../engine.js')
const {
  buildSummarizationInput,
  frameSummary,
  summarizeCompaction,
  resolveConfig,
  COMPACTION_INSTRUCTION,
  INCREMENTAL_SNAPSHOT_INSTRUCTION,
  ARCHIVE_SNAPSHOT_INSTRUCTION,
} = __testables

const sys = { seq: 1, type: 'system/message', data: {} }
const snap = seq => ({ seq, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } })
const user = seq => ({ seq, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } })
const assistant = seq => ({ seq, type: 'assistant/message', data: {} })

function fakeSession(events) {
  const map = new Map(events.map(event => [event.seq, event]))
  return {
    surface: { nodes: events.map(event => event.seq) },
    eventAt(seq) { return map.get(seq) },
    requestHeader() { return { tools: [{ name: 'demo' }] } },
    deriveEventMessage(event) {
      return {
        role: event.type === 'system/message' ? 'system' : event.type === 'assistant/message' ? 'assistant' : 'user',
        content: [{ type: 'text', text: 'message-' + event.seq }],
      }
    },
  }
}

test('native instruction is used for the first snapshot', () => {
  const session = fakeSession([sys, user(2), assistant(3)])
  const input = buildSummarizationInput(session, [2, 3], 'snapshot')
  assert.deepEqual(input.messages.map(message => message.content[0].text), ['message-1', 'message-2', 'message-3'])
  assert.deepEqual(input.tools, [{ name: 'demo' }])
  assert.equal(input.instruction, COMPACTION_INSTRUCTION)
  assert.equal(input.instruction.includes('incremental handoff snapshot'), false)
})

test('later snapshots see the read-only prefix but use the incremental instruction', () => {
  const session = fakeSession([sys, snap(2), user(3), assistant(4)])
  const input = buildSummarizationInput(session, [3, 4], 'snapshot')
  assert.deepEqual(input.messages.map(message => message.content[0].text), [
    'message-1', 'message-2', 'message-3', 'message-4',
  ])
  assert.equal(input.instruction, INCREMENTAL_SNAPSHOT_INSTRUCTION)
  const text = input.instruction
  assert.match(text, /read-only background/)
  assert.match(text, /do NOT summarize, copy, rewrite, merge, or repeat/)
  assert.match(text, /Summarize ONLY the new original messages/)
  assert.match(text, /Output only the new snapshot text/)
})

test('archive consolidation sees only the oldest snapshot pair and uses the archive instruction', () => {
  const session = fakeSession([sys, snap(2), snap(3), snap(4), user(5)])
  const input = buildSummarizationInput(session, [2, 3], 'archive')
  assert.deepEqual(input.messages.map(message => message.content[0].text), ['message-1', 'message-2', 'message-3'])
  assert.equal(input.instruction, ARCHIVE_SNAPSHOT_INSTRUCTION)
  assert.match(input.instruction, /older-history archive/)
})

test('snapshot framing states ordering and makes archives distinct', () => {
  const framed = frameSummary([{ type: 'text', text: 'delta' }], 'snapshot')
  assert.match(framed[0].text, /retained immutable snapshot/)
  assert.match(framed[0].text, /later snapshots and later original messages take precedence/)
  assert.match(framed[0].text, /<compacted-summary>/)
  assert.equal(framed[1].text, 'delta')
  const archive = frameSummary([{ type: 'text', text: 'old' }], 'archive')
  assert.match(archive[0].text, /consolidated archive of older retained snapshots/)
})

function fakeDependencies({ cap, routeTokens = 1000, summaries }) {
  const calls = []
  return {
    calls,
    dependencies: {
      maxSnapshotTokens: cap,
      meter: {
        // Measure just the raw summary block so the test cap is independent of
        // the (much larger) framing text.
        estimateMessage(message) { return message.content[1].text.length },
      },
      async summarize(input) {
        calls.push(input)
        const text = summaries[Math.min(calls.length - 1, summaries.length - 1)]
        return {
          summary: [{ type: 'text', text }],
          rawOutput: [{ type: 'text', text }],
          llmStreamCall: true,
          provider: 'demo',
          model: 'demo',
        }
      },
      recover() { return false },
    },
    prepared: {
      mode: 'snapshot',
      shadowedRouteTokenCount: routeTokens,
      shadowedSeqs: [2, 3],
      start: 2,
      end: 3,
      input: { messages: [], instruction: 'BASE INSTRUCTION' },
    },
    agent: { session: {} },
  }
}

test('over-limit snapshot asks the model to rewrite shorter and accepts the shorter draft', async () => {
  const { dependencies, prepared, agent, calls } = fakeDependencies({
    cap: 20,
    summaries: ['x'.repeat(30), 'short'],
  })
  const result = await summarizeCompaction(dependencies, prepared, agent, 'cid', undefined, () => {}, undefined)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].instruction, 'BASE INSTRUCTION')
  assert.match(calls[1].instruction, /^BASE INSTRUCTION/)
  assert.match(calls[1].instruction, /previous checkpoint draft was too long/)
  assert.match(calls[1].instruction, /hard limit is 20/)
  assert.equal(result.summary[0].text, 'short')
  assert.equal(result.mode, 'snapshot')
  assert.equal(result.checkpointMessage.content[1].text, 'short')
  assert.match(result.checkpointMessage.content[0].text, /retained immutable snapshot/)
})

test('persistently over-limit snapshots fail closed after three drafts without producing a checkpoint', async () => {
  const { dependencies, prepared, agent, calls } = fakeDependencies({
    cap: 20,
    summaries: ['x'.repeat(30)],
  })
  await assert.rejects(
    summarizeCompaction(dependencies, prepared, agent, 'cid', undefined, () => {}, undefined),
    /still exceeds maxSnapshotTokens after 3 attempts/,
  )
  assert.equal(calls.length, 3)
})

test('a summary that is not smaller than its replaced span still fails without a cap retry', async () => {
  const { dependencies, prepared, agent, calls } = fakeDependencies({
    cap: 2000,
    routeTokens: 1000,
    summaries: ['x'.repeat(30), 'short'],
  })
  dependencies.meter.estimateMessage = () => 1000
  await assert.rejects(
    summarizeCompaction(dependencies, prepared, agent, 'cid', undefined, () => {}, undefined),
    /summary is not smaller than the shadowed content/,
  )
  assert.equal(calls.length, 1)
})

test('an over-limit draft that is also not smaller gets a shorter-rewrite attempt first', async () => {
  const { dependencies, prepared, agent, calls } = fakeDependencies({
    cap: 20,
    routeTokens: 20,
    summaries: ['x'.repeat(30), 'short'],
  })
  const result = await summarizeCompaction(dependencies, prepared, agent, 'cid', undefined, () => {}, undefined)
  assert.equal(calls.length, 2)
  assert.match(calls[1].instruction, /<previous-draft>/)
  assert.match(calls[1].instruction, /x{30}/)
  assert.equal(result.summary[0].text, 'short')
})

function heuristicEstimate(message) {
  let tokens = 4
  for (const block of message.content ?? []) {
    if (block.type === 'text' || block.type === 'reasoning') {
      tokens += Math.ceil((block.text ?? '').length / 4) + 4
    } else {
      tokens += 4 + Math.ceil(JSON.stringify(block).length / 4)
    }
  }
  return tokens
}

function createFakeRuntime() {
  const makeSystem = seq => ({
    type: 'system/message',
    seq,
    time: seq,
    data: { turn: 0, step: 0, message: { role: 'system', source: { kind: 'system-prompt' }, content: [{ type: 'text', text: 'system prompt' }] } },
  })
  const makeUser = (seq, text = 'user message') => ({
    type: 'user/message',
    seq,
    time: seq,
    data: { role: 'user', id: 'u' + seq, source: { kind: 'user' }, content: [{ type: 'text', text }] },
  })
  const makeAssistant = seq => ({
    type: 'assistant/message',
    seq,
    time: seq,
    data: {
      turn: 1,
      step: seq,
      message: {
        role: 'assistant',
        id: 'a' + seq,
        source: { kind: 'model', provider: 'demo', model: 'demo' },
        content: [{ type: 'text', text: 'assistant reply' }],
      },
      stream: [],
    },
  })
  const events = [
    makeSystem(0),
    makeUser(1, 'first request'),
    makeAssistant(2),
    makeUser(3, 'second request'),
    makeAssistant(4),
    makeUser(5, 'latest request'),
  ]
  let nextSeq = 6
  const surface = { nodes: events.map(event => event.seq), replaceGeneration: 0, contentGeneration: 0 }
  const eventAt = seq => events[seq]
  function append(type, data, ...options) {
    const seq = nextSeq ++
    const option = options[0]
    const surfaceTypes = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result', 'user/message'])
    const event = { type, seq, time: seq, data }
    if (surfaceTypes.has(type)) {
      const op = option?.surfaceOp ?? 'append'
      event.surfaceOp = op
      if (op === 'append') surface.nodes.push(seq)
      else if (op?.op === 'replace') {
        const from = surface.nodes.indexOf(op.startSeq)
        const to = surface.nodes.indexOf(op.endSeq)
        if (from < 0 || to < from) throw new Error('fake session: bad replace range')
        surface.nodes.splice(from, to - from + 1, seq)
        surface.replaceGeneration += 1
      }
    }
    if (option?.sourceEventSeqs !== undefined) event.sourceEventSeqs = [...option.sourceEventSeqs]
    events.push(event)
    return event
  }
  const session = {
    id: 'fake-session',
    surface,
    get seq() { return nextSeq },
    eventAt,
    append,
    requestHeader() { return { tools: [], config: { provider: 'demo', model: 'demo' } } },
    toolHistory() { return { tools: [], updates: [] } },
    deriveEventMessage(event) {
      if (event.type === 'user/message') return event.data
      if (event.type === 'assistant/message' || event.type === 'system/message') return event.data.message
      return null
    },
    addTurn() {
      append('user/message', makeUser(nextSeq, 'new user request').data)
      append('assistant/message', makeAssistant(nextSeq).data)
    },
  }
  const meter = {
    measure(candidate) {
      assert.equal(candidate, session)
      return { nodes: surface.nodes.map(seq => ({ seq, tokens: 200, heuristicTokens: 200 })) }
    },
    estimateMessage: heuristicEstimate,
  }
  const ctx = {
    tokenMeter: meter,
    sessions: { async flush() {} },
    get() { return undefined },
    waterfall(_name, _payload, fallback) { return fallback() },
    logger: { info() {}, warn() {} },
  }
  return { session, ctx, events, append, makeUser, makeAssistant }
}

function makeEngine(ctx, config = {}) {
  const engine = Object.create(SnapshotCompactionEngine.prototype)
  engine.ctx = ctx
  engine.baseConfig = resolveConfig({
    headroomTokens: 0,
    maxTokens: 1,
    maxSnapshots: 2,
    maxSnapshotTokens: 10000,
    ...config,
  })
  const summaryCalls = []
  engine.summarize = async (input, _agent, _signal) => {
    const archive = input.instruction === ARCHIVE_SNAPSHOT_INSTRUCTION
    const incremental = input.instruction === INCREMENTAL_SNAPSHOT_INSTRUCTION
    const text = archive ? 'Archive snapshot' : incremental ? 'Incremental snapshot' : 'Initial snapshot'
    summaryCalls.push({ archive, incremental, instruction: input.instruction, messages: input.messages })
    return {
      summary: [{ type: 'text', text }],
      rawOutput: [{ type: 'text', text }],
      llmStreamCall: true,
      provider: 'demo',
      model: 'demo',
    }
  }
  return { engine, summaryCalls }
}

function makeAgent(session) {
  return {
    session,
    options: { provider: 'demo', model: 'demo' },
    runMaintenance(task) { return task(new AbortController().signal) },
  }
}

test('manual compactions keep S1 then add S2 from only the new conversation', async () => {
  const { session, ctx } = createFakeRuntime()
  const { engine, summaryCalls } = makeEngine(ctx)
  const agent = makeAgent(session)
  const signal = new AbortController().signal

  const first = await engine.compactNow(agent, signal)
  assert.deepEqual(first.shadowedRange, { start: 1, end: 4 })
  assert.equal(first.summary[0].text, 'Initial snapshot')
  assert.equal(summaryCalls[0].archive, false)
  assert.equal(summaryCalls[0].incremental, false)
  const s1 = session.surface.nodes[1]
  assert.equal(session.eventAt(s1).data.source.kind, 'compact-checkpoint')
  assert.equal(session.surface.nodes.length, 3, 'system + S1 + retained latest message')
  assert.equal(session.surface.nodes[0], 0)
  assert.equal(session.surface.nodes[2], 5)

  session.addTurn()
  session.addTurn()
  const beforeSecond = [...session.surface.nodes]
  const second = await engine.compactNow(agent, signal)
  assert.equal(second.summary[0].text, 'Incremental snapshot')
  assert.equal(summaryCalls[1].incremental, true)
  const s2 = session.surface.nodes[2]
  assert.notEqual(s1, s2)
  assert.equal(session.surface.nodes[1], s1, 'S1 remains untouched in front of S2')
  assert.ok(session.surface.nodes.length < beforeSecond.length)
  assert.equal(session.surface.nodes[0], 0)
  assert.equal(session.eventAt(s2).data.source.kind, 'compact-checkpoint')
  assert.deepEqual(summaryCalls[1].messages.map(m => m.role), ['system', 'user', 'user', 'user', 'assistant', 'user'])
  assert.match(summaryCalls[1].messages[1].content[0].text, /retained immutable snapshot/)

  const s1ContentBefore = JSON.stringify(session.eventAt(s1).data)
  session.addTurn()
  session.addTurn()
  await engine.compactNow(agent, signal)
  assert.equal(JSON.stringify(session.eventAt(s1).data), s1ContentBefore, 'S1 content is never rewritten')
  assert.equal(countSnapshots(session), 2)
})

function countSnapshots(session) {
  return session.surface.nodes.filter(seq => session.eventAt(seq)?.type === 'user/message'
    && session.eventAt(seq)?.data?.source?.kind === 'compact-checkpoint').length
}

test('maxSnapshots: before the next snapshot, oldest adjacent pair is consolidated into an archive', async () => {
  const { session, ctx, events } = createFakeRuntime()
  const { engine, summaryCalls } = makeEngine(ctx, { maxSnapshots: 2 })
  const agent = makeAgent(session)
  const signal = new AbortController().signal

  await engine.compactNow(agent, signal)
  const s1 = session.surface.nodes[1]
  session.addTurn()
  session.addTurn()
  await engine.compactNow(agent, signal)
  const s2 = session.surface.nodes[2]
  assert.equal(countSnapshots(session), 2)

  // An invalid public compactRegion call must not first consolidate the two
  // snapshots as a side effect; range validation precedes the capacity guard.
  const beforeInvalid = [...session.surface.nodes]
  await assert.rejects(engine.compactRegion(999999, 999999, agent, signal), /not found in surface/)
  assert.deepEqual(session.surface.nodes, beforeInvalid)
  assert.equal(countSnapshots(session), 2)

  session.addTurn()
  session.addTurn()
  const before = [...session.surface.nodes]
  await engine.compactNow(agent, signal)

  assert.equal(summaryCalls.length, 4)
  assert.equal(summaryCalls[2].archive, true)
  assert.equal(summaryCalls[3].incremental, true)
  const currentSnapshots = session.surface.nodes.filter(seq => session.eventAt(seq)?.data?.source?.kind === 'compact-checkpoint')
  assert.equal(currentSnapshots.length, 2)
  assert.equal(session.surface.nodes.includes(s1), false, 'old S1 was consolidated')
  assert.equal(session.surface.nodes.includes(s2), false, 'old S2 was consolidated')
  const archiveSeq = currentSnapshots[0]
  assert.match(session.eventAt(archiveSeq).data.content[0].text, /consolidated archive/)
  assert.match(session.eventAt(currentSnapshots[1]).data.content[0].text, /retained immutable snapshot/)
  assert.ok(session.surface.nodes.length < before.length)

  const ends = events.filter(event => event.type === 'compaction/end')
  assert.equal(ends.length, 4)
  assert.ok(ends.every(event => event.data.error === undefined))
  const archiveEvent = events.find(event => event.type === 'compaction/summary' && event.data.shadowedSeqs.includes(s1))
  assert.deepEqual(archiveEvent.data.shadowedSeqs, [s1, s2])
})

test('compactRegion refuses a protected snapshot range', async () => {
  const { session, ctx } = createFakeRuntime()
  const { engine } = makeEngine(ctx)
  const agent = makeAgent(session)
  const signal = new AbortController().signal
  await engine.compactNow(agent, signal)
  const s1 = session.surface.nodes[1]
  session.append('turn/start', { turn: 1 })
  await assert.rejects(engine.compactRegion(s1, s1, agent, signal), /retained compaction snapshots are protected/)
})

test('lowering maxSnapshots below an inherited count consolidates until below the new cap', async () => {
  const { session, ctx } = createFakeRuntime()
  const first = makeEngine(ctx, { maxSnapshots: 10 })
  const agent = makeAgent(session)
  const signal = new AbortController().signal
  for (let index = 0; index < 6; index += 1) {
    if (index > 0) session.addTurn()
    await first.engine.compactNow(agent, signal)
  }
  assert.equal(countSnapshots(session), 6)

  const lowered = makeEngine(ctx, { maxSnapshots: 2 })
  session.addTurn()
  await lowered.engine.compactNow(agent, signal)
  assert.equal(countSnapshots(session), 2)
  assert.equal(lowered.summaryCalls.filter(call => call.archive).length, 5, '6 -> 1 archive needs five merges, then one new snapshot -> 2')
})
