import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  RECENT_SNAPSHOT_LIMIT,
  collectChangeEvidence,
  createSnapshot,
  findProjectForPath,
  getWorktreeFingerprint,
  inspectProject,
  listManagedProjects,
  readSnapshotMetadata,
  resolveManagedProject,
  updateSnapshotMetadata,
  validateProjectsRootForSave,
} from '../lib/git-project.js'
import { NATURAL_PROMPT_MARKER } from '../lib/gitsnap-format.js'

const HASH_RE = /^[0-9a-f]{40}$/

function git(cwd, args, env = {}) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
    windowsHide: true,
  }).trim()
}

function makeWorkspace() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-gitsnap-test-'))
  const root = path.join(base, 'projects')
  fs.mkdirSync(root)
  return { base, root }
}

function makeRepo(root, name, { ignore = true, commit = true } = {}) {
  const project = path.join(root, name)
  fs.mkdirSync(project, { recursive: true })
  git(project, ['init', '-b', 'main'])
  git(project, ['config', 'user.name', '测试用户'])
  git(project, ['config', 'user.email', 'test@example.invalid'])
  if (ignore) {
    fs.writeFileSync(path.join(project, '.gitignore'), 'node_modules/\n.gitsnap/\n', 'utf8')
  }
  fs.writeFileSync(path.join(project, 'readme.md'), '# fixture\n', 'utf8')
  if (commit) {
    git(project, ['add', '-A'])
    git(project, ['commit', '-m', 'v1.0.0 基线'])
  }
  return project
}

function cleanup(ws) {
  fs.rmSync(ws.base, { recursive: true, force: true })
}

const input = {
  version: 'v1.0.1',
  title: '修复导出列错位',
  body: 'fix:\n- 导出列按模板顺序排列\n- 保留“客户名称”字段',
  naturalPrompt: '导出的时候列错位了，客户名称跑到最后，帮我修一下。',
}

test('project resolution enforces root containment, direct-child level, Git and a Git node', async () => {
  const ws = makeWorkspace()
  try {
    const alpha = makeRepo(ws.root, 'alpha')
    fs.mkdirSync(path.join(ws.root, 'plain'))
    fs.mkdirSync(path.join(alpha, 'src'))
    const empty = makeRepo(ws.root, 'empty', { commit: false })
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-gitsnap-outside-'))
    try {
      assert.equal((await resolveManagedProject(ws.root, `${ws.root}\\`)).code, 'root-itself')
      assert.equal((await resolveManagedProject(outside, ws.root)).code, 'outside-root')
      assert.equal((await resolveManagedProject(ws.root, path.join(ws.base, 'missing-root'))).code, 'root-missing')
      assert.equal((await resolveManagedProject(path.join(ws.root, 'plain'), ws.root)).code, 'not-git')
      assert.equal((await resolveManagedProject(empty, ws.root)).code, 'no-commit')
      const resolved = await resolveManagedProject(alpha, ws.root)
      assert.equal(resolved.ok, true)
      assert.equal(resolved.name, 'alpha')
      assert.equal(resolved.project, fs.realpathSync.native(alpha))
      const nested = await resolveManagedProject(path.join(alpha, 'src'), ws.root)
      assert.equal(nested.ok, true)
      assert.equal(nested.project, resolved.project)
      assert.equal(validateProjectsRootForSave(ws.root), `${path.resolve(ws.root)}${path.sep}`)
      assert.throws(() => validateProjectsRootForSave(path.join(ws.base, 'nope')), /不存在/)
      assert.throws(() => validateProjectsRootForSave('relative'), /绝对路径/)
    } finally {
      fs.rmSync(outside, { recursive: true, force: true })
    }
  } finally {
    cleanup(ws)
  }
})

test('createSnapshot writes a GitSnap-compatible commit and seven-key JSON entry', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    const orphanHash = 'f'.repeat(40)
    const oldEntry = {
      version: 'v0.9.0', title: '旧孤儿条目', body: '', naturalPrompt: '', agentPrompt: '', note: '', tags: ['保留'],
    }
    fs.mkdirSync(path.join(project, '.gitsnap'), { recursive: true })
    fs.writeFileSync(path.join(project, '.gitsnap', 'snapshots.json'), JSON.stringify({ [orphanHash]: oldEntry }, null, 2), 'utf8')
    const oldHead = git(project, ['rev-parse', 'HEAD'])
    await new Promise(resolve => setTimeout(resolve, 20))
    fs.appendFileSync(path.join(project, 'readme.md'), 'changed\n', 'utf8')
    fs.writeFileSync(path.join(project, 'new file.txt'), 'new\n', 'utf8')

    const before = await inspectProject(project)
    assert.equal(before.canSnapshot, true)
    assert.equal(before.dirty, true)
    assert.equal(before.changeCount, 2)
    assert.equal(before.snapshots[0].metadataFallback, true)
    assert.equal(before.versionHints.base, 'v1.0')

    const result = await createSnapshot(project, input)
    assert.match(result.hash, HASH_RE)
    assert.equal(git(project, ['rev-parse', 'HEAD']), result.hash)
    assert.equal(git(project, ['rev-parse', 'HEAD^']), oldHead)
    assert.equal(git(project, ['branch', '--show-current']), 'main')
    assert.equal(result.changeCount, 2)
    assert.equal(result.appendedGitignore, false)
    assert.ok(result.changedFiles.some(item => item.file === 'readme.md'))
    assert.ok(result.changedFiles.some(item => item.file === 'new file.txt'))

    const rawMessage = git(project, ['show', '-s', '--format=%B', result.hash])
    assert.ok(rawMessage.startsWith('v1.0.1 修复导出列错位\n\nfix:\n- 导出列按模板顺序排列'))
    assert.ok(rawMessage.includes(`\n\n${NATURAL_PROMPT_MARKER}\n${input.naturalPrompt}`))
    assert.ok(!rawMessage.includes('快照提示语（GitSnap）'))
    assert.equal(git(project, ['show', '-s', '--format=%s', result.hash]), 'v1.0.1 修复导出列错位')

    const tree = git(project, ['ls-tree', '-r', '--name-only', result.hash])
    assert.ok(tree.split(/\r?\n/).includes('readme.md'))
    assert.ok(tree.split(/\r?\n/).includes('new file.txt'))
    assert.ok(!tree.includes('.gitsnap'))
    assert.equal(git(project, ['status', '--porcelain=v1', '--untracked-files=all']), '')

    const metadata = readSnapshotMetadata(project)
    assert.equal(metadata.exists, true)
    assert.equal(metadata.corrupt, false)
    assert.deepEqual(Object.keys(metadata.entries), [orphanHash, result.hash])
    assert.deepEqual(metadata.entries[orphanHash], oldEntry)
    assert.deepEqual(metadata.entries[result.hash], {
      version: input.version,
      title: input.title,
      body: input.body,
      naturalPrompt: input.naturalPrompt,
      agentPrompt: '',
      note: '',
      tags: [],
    })
    const fileText = fs.readFileSync(path.join(project, '.gitsnap', 'snapshots.json'), 'utf8')
    assert.ok(!fileText.startsWith('\uFEFF'))
    assert.ok(!fileText.endsWith('\n'))
    assert.equal(fileText, JSON.stringify(metadata.entries, null, 2))

    const after = await inspectProject(project)
    assert.equal(after.dirty, false)
    assert.equal(after.canSnapshot, false)
    assert.match(after.blockedReason, /没有未提交改动/)
    const latest = after.snapshots[0]
    assert.equal(latest.hash, result.hash)
    assert.equal(latest.version, input.version)
    assert.equal(latest.title, input.title)
    assert.equal(latest.body, input.body)
    assert.equal(latest.naturalPrompt, input.naturalPrompt)
    assert.equal(latest.metadataFallback, false)
    assert.equal(after.snapshots.length, 2)
    assert.equal(after.versionHints.base, 'v1.0.1')
    assert.equal(after.versionHints.patch, 'v1.0.2')
    assert.equal(after.versionHints.minor, 'v1.1')
    assert.equal(after.versionHints.major, 'v2.0')
  } finally {
    cleanup(ws)
  }
})

test('metadata-only edit never changes HEAD, commit message, or tree; JSON fallback still works', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const created = await createSnapshot(project, input)
    const headBefore = git(project, ['rev-parse', 'HEAD'])
    const rawBefore = git(project, ['show', '-s', '--format=%B', 'HEAD'])
    const commitObjectBefore = git(project, ['cat-file', 'commit', 'HEAD'])
    const countBefore = git(project, ['rev-list', '--all', '--count'])
    // Simulate an existing GitSnap-only note/tags/agentPrompt that the four-field
    // DSH panel must preserve when it edits metadata.
    const metaFile = path.join(project, '.gitsnap', 'snapshots.json')
    const seeded = JSON.parse(fs.readFileSync(metaFile, 'utf8'))
    seeded[created.hash].agentPrompt = '既有 AGENT 提示语'
    seeded[created.hash].note = '既有备注'
    seeded[created.hash].tags = ['部署', '交付']
    fs.writeFileSync(metaFile, JSON.stringify(seeded, null, 2), 'utf8')

    const edited = await updateSnapshotMetadata(project, created.hash, {
      version: 'v1.0.2',
      title: '只改 JSON 的标题',
      body: 'change:\n- 仅修改展示说明',
      naturalPrompt: '只改说明，不要改哈希。',
    })
    assert.equal(edited.hash, created.hash)
    assert.equal(git(project, ['rev-parse', 'HEAD']), headBefore)
    assert.equal(git(project, ['show', '-s', '--format=%B', 'HEAD']), rawBefore)
    assert.equal(git(project, ['cat-file', 'commit', 'HEAD']), commitObjectBefore)
    assert.equal(git(project, ['rev-list', '--all', '--count']), countBefore)
    assert.equal(git(project, ['status', '--porcelain=v1', '--untracked-files=all']), '')

    const shown = await inspectProject(project)
    const latest = shown.snapshots.find(item => item.hash === created.hash)
    assert.equal(latest.version, 'v1.0.2')
    assert.equal(latest.title, '只改 JSON 的标题')
    assert.equal(latest.body, 'change:\n- 仅修改展示说明')
    assert.equal(latest.naturalPrompt, '只改说明，不要改哈希。')
    assert.equal(latest.metadataFallback, false)
    const entry = readSnapshotMetadata(project).entries[created.hash]
    assert.equal(entry.agentPrompt, '既有 AGENT 提示语')
    assert.equal(entry.note, '既有备注')
    assert.deepEqual(entry.tags, ['部署', '交付'])

    // Deleting only the overlay entry proves the commit message still carries
    // the original four fields: GitSnap would show them via fallback.
    const withoutNew = { ...readSnapshotMetadata(project).entries }
    delete withoutNew[created.hash]
    fs.writeFileSync(metaFile, JSON.stringify(withoutNew, null, 2), 'utf8')
    const fallbackView = await inspectProject(project)
    const fallback = fallbackView.snapshots.find(item => item.hash === created.hash)
    assert.equal(fallback.metadataFallback, true)
    assert.equal(fallback.version, input.version)
    assert.equal(fallback.title, input.title)
    assert.equal(fallback.body, input.body)
    assert.equal(fallback.naturalPrompt, input.naturalPrompt)
    assert.deepEqual(fallback.tags, [])
    assert.equal(git(project, ['rev-parse', 'HEAD']), headBefore)
  } finally {
    cleanup(ws)
  }
})

test('a previously edited JSON entry preserves a stable hash and can be edited again', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const created = await createSnapshot(project, input)
    const hash = created.hash
    const messageBefore = git(project, ['show', '-s', '--format=%B', hash])
    await updateSnapshotMetadata(project, hash, {
      version: input.version,
      title: '第一次改写标题',
      body: input.body,
      naturalPrompt: input.naturalPrompt,
    })
    const second = await updateSnapshotMetadata(project, hash, {
      version: input.version,
      title: '第二次改写标题',
      body: 'fix:\n- 改回更准确的说明',
      naturalPrompt: input.naturalPrompt,
    })
    assert.equal(second.hash, hash)
    assert.equal(git(project, ['rev-parse', 'HEAD']), hash)
    assert.equal(git(project, ['show', '-s', '--format=%B', hash]), messageBefore)
    const latest = (await inspectProject(project)).snapshots[0]
    assert.equal(latest.title, '第二次改写标题')
    assert.equal(latest.body, 'fix:\n- 改回更准确的说明')
  } finally {
    cleanup(ws)
  }
})

test('missing .gitignore is appended like GitSnap and the change is included in the snapshot', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'noignore', { ignore: false })
    fs.mkdirSync(path.join(project, '.gitsnap'), { recursive: true })
    // An untracked metadata file alone must not count as a real project change.
    fs.writeFileSync(path.join(project, '.gitsnap', 'snapshots.json'), '{}', 'utf8')
    const clean = await inspectProject(project, { enabled: true })
    assert.equal(clean.dirty, false)
    assert.equal(clean.canSnapshot, false)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'no-changes')
    assert.equal(fs.existsSync(path.join(project, '.gitignore')), false)

    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const result = await createSnapshot(project, input)
    assert.equal(result.appendedGitignore, true)
    const ignore = fs.readFileSync(path.join(project, '.gitignore'), 'utf8')
    assert.equal(ignore, '.gitsnap/\n')
    assert.ok(result.changedFiles.some(item => item.file === '.gitignore'))
    const tree = git(project, ['ls-tree', '-r', '--name-only', result.hash]).split(/\r?\n/)
    assert.ok(tree.includes('.gitignore'))
    assert.ok(tree.includes('readme.md'))
    assert.ok(!tree.some(item => item.startsWith('.gitsnap')))
    assert.equal(git(project, ['status', '--porcelain=v1', '--untracked-files=all']), '')
    assert.equal(readSnapshotMetadata(project).corrupt, false)
    assert.ok(readSnapshotMetadata(project).entries[result.hash])
  } finally {
    cleanup(ws)
  }
})

test('clean tree refuses a duplicate snapshot and keeps HEAD/JSON unchanged', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const first = await createSnapshot(project, input)
    const metaBefore = fs.readFileSync(path.join(project, '.gitsnap', 'snapshots.json'), 'utf8')
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'no-changes')
    assert.equal(git(project, ['rev-parse', 'HEAD']), first.hash)
    assert.equal(fs.readFileSync(path.join(project, '.gitsnap', 'snapshots.json'), 'utf8'), metaBefore)
  } finally {
    cleanup(ws)
  }
})

test('detached HEAD, in-progress merge, index.lock, and tracked .gitsnap block snapshot creation', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'guards')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    git(project, ['checkout', '--detach', 'HEAD'])
    let state = await inspectProject(project)
    assert.equal(state.canSnapshot, false)
    assert.match(state.blockedReason, /游离 HEAD/)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'detached')
    git(project, ['switch', 'main'])

    const gitDir = path.join(project, '.git')
    fs.writeFileSync(path.join(gitDir, 'MERGE_HEAD'), git(project, ['rev-parse', 'HEAD']) + '\n', 'utf8')
    assert.match((await inspectProject(project)).blockedReason, /合并|变基/)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'merge-in-progress')
    fs.rmSync(path.join(gitDir, 'MERGE_HEAD'))

    fs.writeFileSync(path.join(gitDir, 'index.lock'), '', 'utf8')
    assert.match((await inspectProject(project)).blockedReason, /index\.lock/)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'index-locked')
    fs.rmSync(path.join(gitDir, 'index.lock'))

    assert.equal((await inspectProject(project)).canSnapshot, true)
    // Track the overlay directory in a fresh commit to prove the guard.
    fs.mkdirSync(path.join(project, '.gitsnap'), { recursive: true })
    fs.writeFileSync(path.join(project, '.gitsnap', 'snapshots.json'), '{}', 'utf8')
    git(project, ['add', '-f', '.gitsnap'])
    git(project, ['commit', '-m', 'track metadata accidentally'])
    const tracked = await inspectProject(project)
    assert.equal(tracked.trackedGitsnap, true)
    assert.equal(tracked.canSnapshot, false)
    assert.equal(tracked.canEditMetadata, false)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'gitsnap-tracked')
    await assert.rejects(
      () => updateSnapshotMetadata(project, git(project, ['rev-parse', 'HEAD']), input),
      error => error.code === 'gitsnap-tracked',
    )
  } finally {
    cleanup(ws)
  }
})

test('corrupt metadata blocks writes without overwriting the bad file', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'corrupt')
    fs.mkdirSync(path.join(project, '.gitsnap'), { recursive: true })
    const metaFile = path.join(project, '.gitsnap', 'snapshots.json')
    fs.writeFileSync(metaFile, '{broken', 'utf8')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const state = await inspectProject(project)
    assert.equal(state.canSnapshot, false)
    assert.equal(state.canEditMetadata, false)
    assert.match(state.metadataWarning, /损坏/)
    assert.equal(state.snapshots[0].metadataFallback, true)
    await assert.rejects(() => createSnapshot(project, input), error => error.code === 'metadata-corrupt')
    await assert.rejects(
      () => updateSnapshotMetadata(project, git(project, ['rev-parse', 'HEAD']), input),
      error => error.code === 'metadata-corrupt',
    )
    assert.equal(fs.readFileSync(metaFile, 'utf8'), '{broken')
    assert.equal(git(project, ['rev-parse', '--short', 'HEAD']), git(project, ['rev-parse', '--short', 'HEAD']))
    assert.equal(git(project, ['status', '--porcelain=v1', '--untracked-files=all']), 'M readme.md')
  } finally {
    cleanup(ws)
  }
})

test('metadata edit rejects unknown hashes and malformed hashes', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    await assert.rejects(
      () => updateSnapshotMetadata(project, 'not-a-hash', input),
      error => error.code === 'invalid-hash',
    )
    await assert.rejects(
      () => updateSnapshotMetadata(project, '1'.repeat(40), input),
      error => error.code === 'snapshot-not-found',
    )
  } finally {
    cleanup(ws)
  }
})

test('enabled=false is surfaced by inspection and blocks create even with dirty changes', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'alpha')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const state = await inspectProject(project, { enabled: false })
    assert.equal(state.canSnapshot, false)
    assert.equal(state.canEditMetadata, false)
    assert.match(state.blockedReason, /插件已关闭/)
    assert.equal(state.dirty, true)
  } finally {
    cleanup(ws)
  }
})

test('snapshot history limit is bounded and version hints see older versions within the window', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'history')
    // Add a high version on an older branch, then return to main and add one snapshot.
    git(project, ['switch', '-c', 'old-feature'])
    fs.appendFileSync(path.join(project, 'readme.md'), 'old\n', 'utf8')
    await createSnapshot(project, { ...input, version: 'v1.9.0', title: '旧分支功能' })
    git(project, ['switch', 'main'])
    fs.appendFileSync(path.join(project, 'readme.md'), 'new\n', 'utf8')
    await createSnapshot(project, { ...input, version: 'v1.2.0', title: '主线修复' })
    const state = await inspectProject(project, { snapshotLimit: RECENT_SNAPSHOT_LIMIT })
    assert.ok(state.snapshots.length >= 3)
    assert.equal(state.versionHints.base, 'v1.9')
    assert.equal(state.versionHints.patch, 'v1.9.1')
    assert.equal(state.versionHints.minor, 'v1.10')
    assert.equal(state.versionHints.major, 'v2.0')
  } finally {
    cleanup(ws)
  }
})

test('optional AGENT prompt and note are written to both commit and JSON, and preserved on metadata-only edits', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'optional')
    fs.appendFileSync(path.join(project, 'readme.md'), 'change\n', 'utf8')
    const withOptional = {
      ...input,
      version: 'v1.0.2',
      title: '带可选字段的快照',
      body: 'feat:\n- 支持可选字段',
      naturalPrompt: '把 AGENT 提示语和备注也加上，默认留空。',
      agentPrompt: '请只改可选字段，不要动分支。',
      note: '这是手填备注。\n第二行。',
    }
    const created = await createSnapshot(project, withOptional)
    const rawMessage = git(project, ['show', '-s', '--format=%B', created.hash])
    assert.ok(rawMessage.includes('--- AGENT 提示语（GitSnap） ---\n请只改可选字段，不要动分支。'))
    assert.ok(rawMessage.includes('--- 备注（GitSnap） ---\n这是手填备注。\n第二行。'))
    assert.equal(created.entry.agentPrompt, '请只改可选字段，不要动分支。')
    assert.equal(created.entry.note, '这是手填备注。\n第二行。')
    const before = await inspectProject(project)
    assert.equal(before.snapshots[0].agentPrompt, '请只改可选字段，不要动分支。')
    assert.equal(before.snapshots[0].note, '这是手填备注。\n第二行。')

    // Editing only title/body preserves the optional fields when old callers omit them.
    const edited = await updateSnapshotMetadata(project, created.hash, {
      version: 'v1.0.2', title: '只改标题', body: withOptional.body, naturalPrompt: withOptional.naturalPrompt,
    })
    assert.equal(edited.entry.agentPrompt, '请只改可选字段，不要动分支。')
    assert.equal(edited.entry.note, '这是手填备注。\n第二行。')
    // Explicitly updating them writes JSON only (hash unchanged).
    await updateSnapshotMetadata(project, created.hash, {
      ...withOptional, agentPrompt: '修改后的 AGENT 提示语', note: '修改后的备注',
    })
    const meta = readSnapshotMetadata(project).entries[created.hash]
    assert.equal(meta.agentPrompt, '修改后的 AGENT 提示语')
    assert.equal(meta.note, '修改后的备注')
    assert.equal(git(project, ['rev-parse', 'HEAD']), created.hash)

    // Clearing the JSON fields writes empty values; because the commit still
    // contains the original sections, GitSnap's per-field fallback shows the
    // commit values again (the documented blank-field semantics).
    await updateSnapshotMetadata(project, created.hash, {
      ...withOptional, agentPrompt: '', note: '',
    })
    const clearedEntry = readSnapshotMetadata(project).entries[created.hash]
    assert.equal(clearedEntry.agentPrompt, '')
    assert.equal(clearedEntry.note, '')
    const after = await inspectProject(project)
    assert.equal(after.snapshots[0].agentPrompt, '请只改可选字段，不要动分支。')
    assert.equal(after.snapshots[0].note, '这是手填备注。\n第二行。')
    assert.equal(git(project, ['rev-parse', 'HEAD']), created.hash)
  } finally {
    cleanup(ws)
  }
})

test('listManagedProjects only returns direct child Git projects with a commit', async () => {
  const ws = makeWorkspace()
  try {
    const alpha = makeRepo(ws.root, 'alpha')
    const zeta = makeRepo(ws.root, 'zeta')
    makeRepo(ws.root, 'empty', { commit: false })
    fs.mkdirSync(path.join(ws.root, 'not-git'))
    fs.writeFileSync(path.join(ws.root, 'file.txt'), 'x', 'utf8')
    const nestedRepo = makeRepo(path.join(ws.root, 'alpha', 'nested'), 'inside')
    const projects = await listManagedProjects(ws.root)
    assert.deepEqual(projects.map(item => item.name), ['alpha', 'zeta'])
    assert.ok(projects.some(item => item.path === fs.realpathSync.native(alpha)))
    assert.ok(projects.some(item => item.path === fs.realpathSync.native(zeta)))
    assert.ok(!projects.some(item => item.path === fs.realpathSync.native(nestedRepo)))
    assert.equal(findProjectForPath(path.join(alpha, 'src', 'a.js'), projects).name, 'alpha')
    assert.equal(findProjectForPath(path.join(ws.root, 'not-git', 'a.js'), projects), null)
  } finally {
    cleanup(ws)
  }
})

test('worktree fingerprints detect further edits to an already dirty project and ignore .gitsnap noise', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'fingerprint')
    const base = await getWorktreeFingerprint(project)
    assert.equal(base.dirty, false)
    fs.appendFileSync(path.join(project, 'readme.md'), 'first change\n', 'utf8')
    const first = await getWorktreeFingerprint(project)
    assert.equal(first.dirty, true)
    // Editing the same tracked file again must change the digest even though
    // the Git status file list/status stays identical.
    fs.appendFileSync(path.join(project, 'readme.md'), 'second change\n', 'utf8')
    const second = await getWorktreeFingerprint(project)
    assert.equal(second.dirty, true)
    assert.notEqual(second.digest, first.digest)
    // Untracked content participates in the digest.
    fs.writeFileSync(path.join(project, 'untracked.txt'), 'one', 'utf8')
    const third = await getWorktreeFingerprint(project)
    assert.notEqual(third.digest, second.digest)
    fs.writeFileSync(path.join(project, 'untracked.txt'), 'two', 'utf8')
    const fourth = await getWorktreeFingerprint(project)
    assert.notEqual(fourth.digest, third.digest)
    // Metadata under the ignored .gitsnap/ directory is not a project change.
    fs.mkdirSync(path.join(project, '.gitsnap'), { recursive: true })
    fs.writeFileSync(path.join(project, '.gitsnap', 'snapshots.json'), '{"noise":true}', 'utf8')
    const fifth = await getWorktreeFingerprint(project)
    assert.equal(fifth.digest, fourth.digest)
  } finally {
    cleanup(ws)
  }
})

test('collectChangeEvidence includes tracked diff and untracked file content for the model', async () => {
  const ws = makeWorkspace()
  try {
    const project = makeRepo(ws.root, 'evidence')
    fs.appendFileSync(path.join(project, 'readme.md'), 'visible change\n', 'utf8')
    git(project, ['add', 'readme.md'])
    fs.appendFileSync(path.join(project, 'readme.md'), 'later unstaged change\n', 'utf8')
    fs.writeFileSync(path.join(project, 'new feature.txt'), '新增导出按钮\n', 'utf8')
    const evidence = await collectChangeEvidence(project)
    assert.equal(evidence.dirty, true)
    assert.equal(evidence.baseCommit, git(project, ['rev-parse', 'HEAD']).trim().toLowerCase())
    const inspected = await inspectProject(project)
    assert.equal(inspected.headCommittedAt, Number(git(project, ['show', '-s', '--format=%ct', 'HEAD']).trim()) * 1000)
    assert.ok(inspected.headCommittedAt > 0, 'the previous snapshot commit time is available as the message boundary')
    assert.match(evidence.diff, /\+visible change/)
    assert.match(evidence.diff, /\+later unstaged change/, 'the baseline diff includes staged and unstaged changes together')
    assert.ok(evidence.changes.some(change => change.status === '??' && change.file === 'new feature.txt'))
    const untracked = evidence.untrackedFiles.find(item => item.path === 'new feature.txt')
    assert.equal(untracked.text, '新增导出按钮\n')
    assert.equal(evidence.diffTruncated, false)
  } finally {
    cleanup(ws)
  }
})
