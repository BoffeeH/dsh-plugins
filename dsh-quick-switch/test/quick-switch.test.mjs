import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const ENTRY_ID = 'dsh-quick-switch'
const PKG = '@local/dsh-quick-switch'
const VIEW_KEY = 'dsh.workspace.view.v5'
const ALL_COMMANDS = [
  'quickSwitch.returnToChat',
  'quickSwitch.previousChat',
  'quickSwitch.nextChat',
  'quickSwitch.previousWorkspace',
  'quickSwitch.nextWorkspace',
]

const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))

function createHarness(spec = {}) {
  const storage = new Map()
  const document = {
    activeElement: null,
    querySelector: () => null,
  }

  let definition
  const window = {
    __ModuleLoader__: { load(value) { definition = value } },
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null },
      setItem(key, value) { storage.set(key, String(value)) },
      removeItem(key) { storage.delete(key) },
    },
  }
  const sandbox = {
    window,
    document,
    localStorage: window.localStorage,
    setTimeout,
    clearTimeout,
    console,
    Promise,
    Date,
    JSON,
    Set,
    Map,
    Object,
    Array,
    String,
    Number,
    Math,
    Symbol,
    Error,
    TypeError,
    RegExp,
  }
  sandbox.globalThis = sandbox
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  assert.equal(definition.id, PKG)
  const React = {
    createElement: (...args) => args,
    Fragment: Symbol('Fragment'),
    useCallback: fn => fn,
    useEffect: () => {},
    useId: () => ':r0:',
    useState: value => [value, () => {}],
  }
  const plugin = definition.factory((id) => {
    if (id === 'react') return React
    throw new Error(`unexpected module request: ${id}`)
  })

  const byId = {}
  const workspaceItems = []
  for (const workspace of spec.workspaces ?? []) {
    const item = {
      workspaceId: workspace.id,
      path: `C:/work/${workspace.id}`,
      title: workspace.title ?? workspace.id,
      sessionIds: [...workspace.sessions.map(session => session.id)],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
    workspaceItems.push(item)
    for (const session of workspace.sessions) {
      byId[session.id] = {
        id: session.id,
        title: session.id,
        displayTitle: session.id,
        cwd: item.path,
        ...(session.parentId === undefined ? {} : { parentId: session.parentId }),
        ...(session.origin === undefined ? {} : { origin: session.origin }),
        running: false,
        retainedBy: {},
        blank: session.blank === true,
        updatedAt: session.updatedAt ?? 0,
      }
    }
  }
  for (const session of spec.ungrouped ?? []) {
    byId[session.id] = {
      id: session.id,
      title: session.id,
      displayTitle: session.id,
      ...(session.parentId === undefined ? {} : { parentId: session.parentId }),
      ...(session.origin === undefined ? {} : { origin: session.origin }),
      running: false,
      retainedBy: {},
      blank: session.blank === true,
      updatedAt: session.updatedAt ?? 0,
    }
  }
  const state = {
    sessions: { ids: Object.keys(byId), byId, phase: 'ready', projectionsBySession: {} },
    workspaces: {
      items: workspaceItems,
      archivedSessionIds: [...(spec.archived ?? [])],
      pinnedSessionIds: [...(spec.pinned ?? [])],
      state: 'idle',
      phase: 'ready',
      error: null,
    },
    config: {
      cycle: spec.cycle === true,
      boundaryNotice: spec.boundaryNotice !== false,
    },
    user: {},
    opened: [],
    openedWorkspaces: [],
    focusCalls: 0,
    created: [],
    focusMode: spec.focusMode === 'noop' ? 'noop' : 'immediate',
  }
  const setMain = (id) => {
    for (const row of Object.values(byId)) row.retainedBy = {}
    if (byId[id] !== undefined) byId[id].retainedBy = { mainView: 1 }
  }
  if (spec.main !== undefined) setMain(spec.main)
  if (spec.storage) storage.set(VIEW_KEY, JSON.stringify(spec.storage))

  const commands = new Map()
  const slots = {}
  const catalog = []
  const form = {
    getSnapshot: () => ({
      status: state.config.__loading === true ? 'loading' : 'ready',
      value: state.config.__loading === true ? undefined : { ...state.config },
      base: undefined,
      user: { ...state.user },
      revision: 1,
      writable: state.config.__readOnly !== true,
    }),
    subscribe: () => () => {},
    set: async (field, value) => {
      state.config = { ...state.config, [field]: value }
      state.user = { ...state.user, [field]: value }
      return true
    },
    unset: async (field) => {
      state.config = { ...state.config, [field]: field === 'cycle' ? false : true }
      const next = { ...state.user }
      delete next[field]
      state.user = next
      return true
    },
  }
  const ctx = {
    effect: (callback) => callback(),
    locale: {
      register: () => () => {},
      bind: () => (key, params) => params === undefined ? key : `${key}:${JSON.stringify(params)}`,
    },
    configForms: { get: (id) => { assert.equal(id, ENTRY_ID); return form } },
    shortcuts: {
      register: (command) => {
        assert.equal(commands.has(command.id), false)
        commands.set(command.id, command)
        return () => {}
      },
      catalog: { getSnapshot: () => catalog, subscribe: () => () => {} },
    },
    sessions: {
      list: { getSnapshot: () => state.sessions },
      binding: (id) => byId[id] === undefined ? undefined : { ctx: { id } },
    },
    workspaces: { list: { getSnapshot: () => state.workspaces } },
    uiWorkspace: {
      openSession: (id) => {
        state.opened.push(id)
        setMain(id)
      },
      openWorkspace: (workspaceId) => {
        state.openedWorkspaces.push(workspaceId)
        if (spec.openWorkspaceError === true) return Promise.reject(new Error('refused'))
        const workspace = state.workspaces.items.find(item => item.workspaceId === workspaceId)
        assert.ok(workspace, `unknown workspace ${workspaceId}`)
        let blank = workspace.sessionIds.find(id => byId[id] !== undefined && byId[id].blank === true
          && !state.workspaces.archivedSessionIds.includes(id))
        if (blank === undefined) {
          blank = `new-blank-${workspaceId}-${state.created.length + 1}`
          state.created.push(blank)
          byId[blank] = {
            id: blank,
            title: '',
            displayTitle: '',
            cwd: workspace.path,
            running: false,
            retainedBy: {},
            blank: true,
            updatedAt: 1,
          }
          state.sessions.ids.push(blank)
          workspace.sessionIds.unshift(blank)
        }
        setMain(blank)
        if (spec.openWorkspaceSupersedeTo !== undefined) setMain(spec.openWorkspaceSupersedeTo)
        return Promise.resolve()
      },
    },
    conversation: {
      input: {
        for: () => ({
          focus: () => {
            state.focusCalls += 1
            if (state.focusMode !== 'noop') {
              document.activeElement = { isContentEditable: true, closest: () => null }
            }
          },
        }),
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) } },
    get: (name) => {
      if (name === 'conversation') return ctx.conversation
      if (name === 'layout') return ctx.layout
      return undefined
    },
    slots: {
      inject: (name, callback) => {
        assert.equal(slots[name], undefined, `slot injected twice: ${name}`)
        slots[name] = callback()
        return () => {}
      },
      register: (options, Component) => ({ options, Component }),
    },
  }

  plugin.apply(ctx)

  let notice
  const notices = []
  const overlay = slots['shell.overlay']
  const overlayInject = overlay.options.inject()
  overlayInject.hooks.notice.subscribe(() => {
    notice = overlayInject.hooks.notice.getSnapshot()
    if (notice !== null) notices.push(notice)
  })

  const list = (commandId) => {
    const command = commands.get(commandId)
    assert.ok(command, `missing command ${commandId}`)
    return command
  }
  const invoke = (commandId, context = {}) => {
    const command = list(commandId)
    const resolution = command.resolve({ modal: null, region: 'page', ...context })
    if (resolution.status === 'handled') resolution.run()
    return resolution
  }
  return {
    plugin, state, commands, slots, form, document, storage, notices,
    get notice() { return notice },
    list, invoke, setMain,
    async invokeAndSettle(commandId, context) {
      const result = invoke(commandId, context)
      await wait(30)
      return result
    },
    close: () => {
      for (const command of commands.values()) {
        // Nothing global to dispose in this harness.
        void command
      }
    },
  }
}

test('registers exactly the five commands with conflict-free desktop defaults and no sidebar/right-panel surface', () => {
  const harness = createHarness({ workspaces: [] })
  assert.deepEqual([...harness.commands.keys()].sort(), [...ALL_COMMANDS].sort())
  assert.deepEqual(Object.keys(harness.slots).sort(), ['plugins.bundle.config', 'shell.overlay'])
  const config = harness.slots['plugins.bundle.config']
  assert.equal(config.options.key, PKG)
  assert.equal(config.options.locale, 'quickSwitch')
  const expected = {
    'quickSwitch.returnToChat': { code: 'KeyH', modifiers: ['alt'] },
    'quickSwitch.previousChat': { code: 'ArrowUp', modifiers: ['alt'] },
    'quickSwitch.nextChat': { code: 'ArrowDown', modifiers: ['alt'] },
    'quickSwitch.previousWorkspace': { code: 'ArrowUp', modifiers: ['primary', 'alt'] },
    'quickSwitch.nextWorkspace': { code: 'ArrowDown', modifiers: ['primary', 'alt'] },
  }
  for (const [id, binding] of Object.entries(expected)) {
    const command = harness.list(id)
    for (const profile of ['desktop:macos', 'desktop:windows']) {
      assert.deepEqual(JSON.parse(JSON.stringify(command.defaults[profile])), binding, `${id} ${profile}`)
    }
    assert.equal(command.defaults['desktop:linux'], undefined)
    assert.deepEqual([...command.regions], ['page', 'editable'])
    assert.deepEqual([...command.modals], ['sidebar'])
    assert.equal(typeof command.label(), 'string')
    assert.ok(command.label().length > 0)
    assert.ok(Array.isArray(command.aliases))
  }
  assert.equal(harness.list('quickSwitch.returnToChat').defaults['web:windows'].code, 'KeyH')
  assert.deepEqual([...harness.list('quickSwitch.returnToChat').defaults['web:windows'].modifiers], ['primary', 'alt'])
  for (const command of harness.commands.values()) {
    assert.equal(command.defaults['web:linux'], undefined)
  }
  const injected = config.options.inject()
  assert.equal(injected.hooks.settings, harness.form)
  assert.equal(injected.hooks.shortcuts.getSnapshot().length, 0)
  assert.equal(typeof injected.save, 'function')
  assert.equal(typeof injected.unset, 'function')
})

test('settings write through the host ConfigForm and preserve the cycle default as off', async () => {
  const harness = createHarness({ workspaces: [] })
  assert.equal(harness.state.config.cycle, false)
  assert.equal(harness.state.config.boundaryNotice, true)
  const injected = harness.slots['plugins.bundle.config'].options.inject()
  assert.equal(await injected.save('cycle', true), true)
  assert.equal(harness.state.config.cycle, true)
  assert.equal(await injected.unset('cycle'), true)
  assert.equal(harness.state.config.cycle, false)
  assert.equal('cycle' in harness.state.user, false)
})

test('return-to-chat opens the exact chat the main view retained, even if another chat is newer, and focuses the composer', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'chat-current', updatedAt: 10 },
        { id: 'chat-newer', updatedAt: 100 },
      ],
    }],
    main: 'chat-current',
  })
  const resolution = await harness.invokeAndSettle('quickSwitch.returnToChat')
  assert.equal(resolution.status, 'handled')
  assert.deepEqual(harness.state.opened, ['chat-current'])
  assert.equal(harness.state.focusCalls, 1)
  assert.equal(harness.document.activeElement.isContentEditable, true)
  assert.equal(harness.notices.length, 0)
})

test('return-to-chat falls back to the most recently active ordinary chat, skipping archived and subagent rows', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'chat-old', updatedAt: 100 },
        { id: 'chat-recent', updatedAt: 500 },
        { id: 'chat-archived', updatedAt: 900 },
        { id: 'chat-subagent', updatedAt: 2000, origin: 'subagent', parentId: 'chat-old' },
      ],
    }],
    archived: ['chat-archived'],
  })
  await harness.invokeAndSettle('quickSwitch.returnToChat')
  assert.deepEqual(harness.state.opened, ['chat-recent'])
  assert.equal(harness.state.focusCalls, 1)
})

test('return-to-chat reports when no chat exists', async () => {
  const harness = createHarness({ workspaces: [] })
  await harness.invokeAndSettle('quickSwitch.returnToChat')
  assert.deepEqual(harness.state.opened, [])
  assert.equal(harness.notices.at(-1).text, 'notice.noChat')
})

test('chat navigation follows the default updated sidebar order and stops at both ends when cycling is off', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'chat-10', updatedAt: 10 },
        { id: 'chat-30', updatedAt: 30 },
        { id: 'chat-20', updatedAt: 20 },
      ],
    }],
    main: 'chat-30',
  })
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['chat-20'])
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['chat-20', 'chat-10'])
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['chat-20', 'chat-10'])
  assert.equal(harness.notices.at(-1).text, 'notice.lastChat')
  harness.setMain('chat-30')
  harness.invoke('quickSwitch.previousChat')
  assert.deepEqual(harness.state.opened, ['chat-20', 'chat-10'])
  assert.equal(harness.notices.at(-1).text, 'notice.firstChat')
})

test('cycle wraps chat navigation at both ends and boundary notices can be silenced', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'chat-a', updatedAt: 30 },
        { id: 'chat-b', updatedAt: 20 },
        { id: 'chat-c', updatedAt: 10 },
      ],
    }],
    main: 'chat-a',
    cycle: true,
  })
  harness.invoke('quickSwitch.previousChat')
  assert.deepEqual(harness.state.opened, ['chat-c'])
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['chat-c', 'chat-a'])
  assert.equal(harness.notices.length, 0)

  const quiet = createHarness({
    workspaces: [{ id: 'ws-a', sessions: [{ id: 'only', updatedAt: 1 }] }],
    main: 'only',
    boundaryNotice: false,
  })
  quiet.invoke('quickSwitch.nextChat')
  quiet.invoke('quickSwitch.previousChat')
  assert.deepEqual(quiet.state.opened, [])
  assert.equal(quiet.notices.length, 0)
})

test('chat order matches the sidebar: pinned chats lead, only the selected blank is visible, archived and side rows are skipped', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'blank-hidden', updatedAt: 500, blank: true },
        { id: 'pinned-old', updatedAt: 5 },
        { id: 'regular-new', updatedAt: 60 },
        { id: 'regular-old', updatedAt: 30 },
        { id: 'archived-newest', updatedAt: 90 },
        { id: 'side-row', updatedAt: 80, origin: 'side', parentId: 'regular-new' },
      ],
    }],
    pinned: ['pinned-old'],
    archived: ['archived-newest'],
    main: 'pinned-old',
  })
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['regular-new'])
  harness.setMain('pinned-old')
  harness.invoke('quickSwitch.previousChat')
  assert.equal(harness.notices.at(-1).text, 'notice.firstChat')
  harness.setMain('blank-hidden')
  harness.invoke('quickSwitch.previousChat')
  assert.equal(harness.notices.at(-1).text, 'notice.firstChat')
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['regular-new', 'pinned-old'])
})

test('manual sidebar order and saved per-workspace order are honored', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'm1', updatedAt: 50 },
        { id: 'm2', updatedAt: 40 },
        { id: 'm3', updatedAt: 30 },
      ],
    }],
    main: 'm1',
    storage: {
      orderBy: 'manual',
      sessionOrderByAccount: { 'ws-a': ['m3', 'm1', 'm2'] },
    },
  })
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['m2'])
  harness.setMain('m1')
  harness.invoke('quickSwitch.previousChat')
  assert.deepEqual(harness.state.opened, ['m2', 'm3'])
  harness.setMain('m1')
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['m2', 'm3', 'm2'])
})

test('in the flat sidebar view, chat order follows the flat list narrowed to the current workspace', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 50 }, { id: 'a2', updatedAt: 40 }] },
      { id: 'ws-b', sessions: [{ id: 'b1', updatedAt: 90 }, { id: 'b2', updatedAt: 80 }] },
    ],
    main: 'a1',
    storage: {
      groupBy: 'flat',
      orderBy: 'manual',
      sessionOrderByAccount: {
        // Cross-workspace flat order; restricting to ws-a gives [a2, a1].
        __flat_session_order__: ['b1', 'a2', 'b2', 'a1'],
        'ws-a': ['a1', 'a2'],
      },
    },
  })
  // Flat order restricted to ws-a is [a2, a1]; a1 is last.
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, [])
  assert.equal(harness.notices.at(-1).text, 'notice.lastChat')
  harness.invoke('quickSwitch.previousChat')
  assert.deepEqual(harness.state.opened, ['a2'])
  harness.setMain('a2')
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['a2', 'a1'])
})

test('moving to the next workspace opens its most recently active ordinary chat and skips archived and blank rows', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      {
        id: 'ws-b',
        sessions: [
          { id: 'b1', updatedAt: 5 },
          { id: 'b2', updatedAt: 30 },
          { id: 'b-archived', updatedAt: 99 },
          { id: 'b-blank', updatedAt: 300, blank: true },
          { id: 'b-side', updatedAt: 80, origin: 'side', parentId: 'b2' },
        ],
      },
    ],
    archived: ['b-archived'],
    main: 'a1',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.opened, ['b2'])
  assert.deepEqual(harness.state.openedWorkspaces, [])
  assert.equal(harness.state.focusCalls, 1)
})

test('workspace navigation follows workspace order and stops or wraps at the ends', async () => {
  const spec = {
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-b', sessions: [{ id: 'b1', updatedAt: 20 }] },
    ],
    main: 'a1',
  }
  const stopped = createHarness(spec)
  stopped.invoke('quickSwitch.previousWorkspace')
  assert.deepEqual(stopped.state.opened, [])
  assert.equal(stopped.notices.at(-1).text, 'notice.firstWorkspace')
  stopped.setMain('b1')
  stopped.invoke('quickSwitch.nextWorkspace')
  assert.deepEqual(stopped.state.opened, [])
  assert.equal(stopped.notices.at(-1).text, 'notice.lastWorkspace')

  const wrapped = createHarness({ ...spec, cycle: true })
  wrapped.invoke('quickSwitch.previousWorkspace')
  assert.deepEqual(wrapped.state.opened, ['b1'])
  wrapped.setMain('b1')
  wrapped.invoke('quickSwitch.nextWorkspace')
  assert.deepEqual(wrapped.state.opened, ['b1', 'a1'])
  assert.equal(wrapped.notices.length, 0)
})

test('with a single workspace and cycle on, workspace navigation is a no-op instead of opening another chat in it', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'chat-current', updatedAt: 10 },
        { id: 'chat-newer', updatedAt: 100 },
      ],
    }],
    main: 'chat-current',
    cycle: true,
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  await harness.invokeAndSettle('quickSwitch.previousWorkspace')
  assert.deepEqual(harness.state.opened, [])
  assert.deepEqual(harness.state.openedWorkspaces, [])
  assert.equal(harness.state.sessions.byId['chat-current'].retainedBy.mainView, 1)
  assert.equal(harness.notices.length, 0)
})

test('switching to a workspace with no chats opens a blank chat through openWorkspace and then focuses it', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-empty', sessions: [] },
    ],
    main: 'a1',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.openedWorkspaces, ['ws-empty'])
  assert.equal(harness.state.created.length, 1)
  const created = harness.state.created[0]
  assert.equal(harness.state.sessions.byId[created].blank, true)
  assert.equal(harness.state.sessions.byId[created].retainedBy.mainView, 1)
  assert.equal(harness.state.focusCalls, 1)
  assert.equal(harness.notices.length, 0)
})

test('a workspace with only a hidden blank reuses that blank instead of treating it as a chat', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-blank', sessions: [{ id: 'existing-blank', updatedAt: 500, blank: true }] },
    ],
    main: 'a1',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.openedWorkspaces, ['ws-blank'])
  assert.equal(harness.state.created.length, 0)
  assert.equal(harness.state.opened.length, 0)
  assert.equal(harness.state.sessions.byId['existing-blank'].retainedBy.mainView, 1)
  assert.equal(harness.state.focusCalls, 1)
})

test('workspace with only archived chats is treated as having no chat and opens a blank', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-archived', sessions: [{ id: 'arch', updatedAt: 99 }] },
    ],
    archived: ['arch'],
    main: 'a1',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.openedWorkspaces, ['ws-archived'])
  assert.equal(harness.state.created.length, 1)
})

test('an ungrouped current chat anchors workspace navigation at the first/last workspace', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-b', sessions: [{ id: 'b1', updatedAt: 20 }] },
    ],
    ungrouped: [{ id: 'loose', updatedAt: 300 }],
    main: 'loose',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.opened, ['a1'])
  harness.setMain('loose')
  await harness.invokeAndSettle('quickSwitch.previousWorkspace')
  assert.deepEqual(harness.state.opened, ['a1', 'b1'])
})

test('with no main-view chat, navigation anchors on the most recently active chat and workspace', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 100 }, { id: 'a2', updatedAt: 10 }] },
      { id: 'ws-b', sessions: [{ id: 'b1', updatedAt: 300 }, { id: 'b2', updatedAt: 200 }] },
    ],
  })
  // Anchor is b1 (most recent, top of ws-b). Next at the end stops; previous goes to ws-a and opens a1.
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.opened, [])
  assert.equal(harness.notices.at(-1).text, 'notice.lastWorkspace')
  await harness.invokeAndSettle('quickSwitch.previousWorkspace')
  assert.deepEqual(harness.state.opened, ['a1'])
})

test('a subagent main-view chat navigates from its top-level parent for chat/workspace moves', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'parent-1', updatedAt: 30 },
        { id: 'top-2', updatedAt: 20 },
        { id: 'child', updatedAt: 999, origin: 'subagent', parentId: 'parent-1' },
      ],
    }],
    main: 'child',
  })
  // Returning to the chat you left restores the exact main-view conversation,
  // while chat/workspace moves anchor on its top-level parent.
  await harness.invokeAndSettle('quickSwitch.returnToChat')
  assert.deepEqual(harness.state.opened, ['child'])
  harness.setMain('child')
  harness.invoke('quickSwitch.nextChat')
  assert.deepEqual(harness.state.opened, ['child', 'top-2'])
})

test('modals block commands, the sidebar modal and page region are allowed, terminal input passes through', () => {
  const harness = createHarness({
    workspaces: [{ id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] }],
    main: 'a1',
  })
  assert.equal(harness.invoke('quickSwitch.nextChat', { modal: 'settings' }).status, 'blocked')
  assert.deepEqual(harness.state.opened, [])
  assert.equal(harness.invoke('quickSwitch.nextChat', { modal: 'shortcuts' }).status, 'blocked')
  assert.equal(harness.invoke('quickSwitch.nextChat', { modal: 'sidebar' }).status, 'handled')
  assert.equal(harness.invoke('quickSwitch.nextChat', { region: 'terminal' }).status, 'pass')
})

test('openWorkspace rejection shows a failure notice instead of claiming success', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-empty', sessions: [] },
    ],
    main: 'a1',
    openWorkspaceError: true,
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.openedWorkspaces, ['ws-empty'])
  assert.equal(harness.notices.at(-1).text, 'notice.switchFailed')
  assert.equal(harness.notices.at(-1).tone, 'error')
  assert.equal(harness.state.focusCalls, 0)
})

test('blank-workspace focus waits for the blank and does not steal focus from a chat opened meanwhile', async () => {
  const harness = createHarness({
    workspaces: [
      { id: 'ws-a', sessions: [{ id: 'a1', updatedAt: 10 }] },
      { id: 'ws-empty', sessions: [], },
    ],
    main: 'a1',
    openWorkspaceSupersedeTo: 'a1',
  })
  await harness.invokeAndSettle('quickSwitch.nextWorkspace')
  assert.deepEqual(harness.state.openedWorkspaces, ['ws-empty'])
  assert.equal(harness.state.sessions.byId['a1'].retainedBy.mainView, 1)
  assert.equal(harness.state.focusCalls, 0)
})

test('the composer retry stops after the first try when the user moves focus to another control', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [{ id: 'a1', updatedAt: 20 }, { id: 'a2', updatedAt: 10 }],
    }],
    main: 'a1',
    focusMode: 'noop',
  })
  harness.document.activeElement = { tagName: 'BUTTON', isContentEditable: false, closest: () => null }
  harness.invoke('quickSwitch.nextChat')
  // The first attempt runs on the next tick; focus stays on the user's button
  // because the editor is not mounted yet. Later retries must not take it.
  await wait(160)
  assert.deepEqual(harness.state.opened, ['a2'])
  assert.equal(harness.state.focusCalls, 1)
  assert.equal(harness.document.activeElement.tagName, 'BUTTON')
})

test('a still-loading settings form reads as cycle off and boundary notice on', async () => {
  const harness = createHarness({
    workspaces: [{
      id: 'ws-a',
      sessions: [
        { id: 'a1', updatedAt: 20 },
        { id: 'a2', updatedAt: 10 },
      ],
    }],
    main: 'a1',
  })
  harness.state.config.__loading = true
  harness.invoke('quickSwitch.previousChat')
  assert.deepEqual(harness.state.opened, [])
  assert.equal(harness.notices.at(-1).text, 'notice.firstChat')
})
