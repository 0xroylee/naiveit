import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import manifest from '../packages/cli/package.json'

// Ship the CLI and editable game together without workspace links or build output.
const stage = mkdtempSync(join(tmpdir(), 'naiveit-pack-'))
try {
  const { version, license, type, engines } = manifest
  const name = 'naiveit'
  const pkg = {
    name,
    version,
    repository: { type: 'git', url: 'git+https://github.com/0xroylee/naiveit.git' },
    description: 'Build, preview and film editable Three.js puppet games with Bun.',
    license,
    type,
    engines,
    dependencies: manifest.dependencies,
    bin: { [name]: './bin/' + name },
  }
  writeFileSync(join(stage, 'package.json'), JSON.stringify(pkg, null, 2))
  const excluded = new Set(
    [
      // The meadow is a standalone website download, never a CLI template or cast source.
      'examples/meadow',
      'examples/jaipur-express', // The standalone bus demo has its own browser build.
      'examples/zero-to-sheep', // This demo film is never a CLI template.
      'examples/horn-ok-please', // The rhythm game is a standalone example.
      'examples/skit/public/models',
      'examples/flair/public/models',
      'examples/studio/public/models',
      'examples/elevator/public/models',
    ].map((path) => resolve(path)),
  )
  for (const path of [
    'bin',
    'packages/cli/src',
    'packages/game',
    'skills',
    'examples',
    'README.md',
    'ASSETS.md',
    'LICENSE',
  ]) {
    cpSync(path, join(stage, path), {
      recursive: true,
      filter: (file) =>
        !excluded.has(resolve(file)) &&
        !['node_modules', 'dist', '.scratch', '.DS_Store', 'bun.lock'].includes(basename(file)) &&
        !/^\.env(?:\.|$)/.test(basename(file)),
    })
  }
  const destination = process.argv[2] ?? process.cwd()
  const result = Bun.spawnSync([process.execPath, 'pm', 'pack', '--destination', destination], {
    cwd: stage,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  process.exitCode = result.exitCode
} finally {
  rmSync(stage, { recursive: true, force: true })
}
