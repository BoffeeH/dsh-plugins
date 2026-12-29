import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  AUTO_SNAPSHOT_SESSIONS_VERSION,
  createAutoSnapshotSessionStore,
} from '../lib/auto-snapshot-sessions.js'

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-gitsnap-auto-sessions-'))
  return { dir, file: path.join(dir, 'state.json') }
}

test('per-conversation auto snapshot switches default off, stay isolated, and persist across store instances', () => {
  const { dir, file } = tempFile()
  try {
    const first = createAutoSnapshotSessionStore(file)
    assert.equal(first.isEnabled('session-a'), false)
    assert.equal(first.isEnabled('session-b'), false)
    assert.deepEqual(first.listEnabled(), [])
    assert.equal(fs.existsSync(file), false, 'default-off reads do not create a file')

    assert.equal(first.setEnabled('session-a', true), true)
    assert.equal(first.setEnabled('session-a', true), false, 'an unchanged toggle is a no-op')
    assert.equal(first.isEnabled('session-a'), true)
    assert.equal(first.isEnabled('session-b'), false)
    assert.deepEqual(first.listEnabled(), ['session-a'])

    const second = createAutoSnapshotSessionStore(file)
    assert.equal(second.isEnabled('session-a'), true, 'enabled conversation survives a fresh store instance')
    assert.equal(second.isEnabled('session-b'), false, 'other conversations are still off by default')
    second.setEnabled('session-b', true)
    assert.deepEqual(second.listEnabled(), ['session-a', 'session-b'])
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
      version: AUTO_SNAPSHOT_SESSIONS_VERSION,
      enabledSessionIds: ['session-a', 'session-b'],
    })

    second.setEnabled('session-a', false)
    assert.equal(second.isEnabled('session-a'), false)
    assert.equal(second.isEnabled('session-b'), true)
    const third = createAutoSnapshotSessionStore(file)
    assert.deepEqual(third.listEnabled(), ['session-b'], 'only the enabled conversation is persisted')
    assert.throws(() => third.setEnabled('', true), /缺少对话 ID/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a corrupt per-conversation settings file falls back to all off and can be repaired by a toggle', () => {
  const { dir, file } = tempFile()
  try {
    fs.writeFileSync(file, '{broken', 'utf8')
    const store = createAutoSnapshotSessionStore(file)
    assert.equal(store.isEnabled('session-a'), false)
    assert.equal(store.setEnabled('session-a', true), true)
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
      version: AUTO_SNAPSHOT_SESSIONS_VERSION,
      enabledSessionIds: ['session-a'],
    })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
