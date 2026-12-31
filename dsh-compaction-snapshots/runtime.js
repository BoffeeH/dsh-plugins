/**
 * Resolve DSH runtime packages for a profile plugin.
 *
 * Desktop keeps @deepseek-ai/* and zod inside the installed app.asar rather
 * than in the profile's node_modules. A process-local ESM resolve hook points
 * those bare imports at the already-installed DSH runtime, matching how the
 * running host itself resolves its own modules. No dependency is installed or
 * copied by this file.
 */

import { existsSync, realpathSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RESOLVER_KEY = Symbol.for('@local/dsh-compaction-snapshots/runtime-resolver')
let anchorUrl

function isFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function hasRuntimeModules(root) {
  return isFile(join(root, 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
    && isFile(join(root, 'node_modules', 'zod', 'package.json'))
}

function findRuntimeManifest() {
  const candidates = []
  if (typeof process.env.DSH_INSTALL_DIR === 'string' && isAbsolute(process.env.DSH_INSTALL_DIR)) {
    candidates.push(join(process.env.DSH_INSTALL_DIR, 'package.json'))
  }
  if (typeof process.resourcesPath === 'string' && isAbsolute(process.resourcesPath)) {
    candidates.push(join(process.resourcesPath, 'app.asar', 'package.json'))
    candidates.push(join(process.resourcesPath, 'app', 'package.json'))
  }
  for (const candidate of candidates) {
    if (!isFile(candidate)) continue
    if (hasRuntimeModules(dirname(candidate))) return realpathSync(candidate)
  }
  return undefined
}

/** Install the resolver once for this Node process; safe to call repeatedly. */
export function installRuntimeResolver() {
  const existing = globalThis[RESOLVER_KEY]
  if (existing !== undefined) {
    anchorUrl = existing.anchorUrl
    return
  }
  const manifest = findRuntimeManifest()
  if (manifest === undefined) throw new Error('snapshot compaction: cannot locate the installed DSH runtime modules')
  anchorUrl = pathToFileURL(manifest).href
  const pluginRoot = new URL('.', import.meta.url).href
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier === 'zod' || specifier.startsWith('@deepseek-ai/'))
        && typeof context.parentURL === 'string'
        && context.parentURL.startsWith(pluginRoot)
      ) {
        return nextResolve(specifier, { ...context, parentURL: anchorUrl })
      }
      return nextResolve(specifier, context)
    },
  })
  globalThis[RESOLVER_KEY] = { anchorUrl }
}

// Exported only for diagnostics in local tests.
export function runtimeAnchor() {
  return anchorUrl
}
