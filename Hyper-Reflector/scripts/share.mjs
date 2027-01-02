// Builds the app and zips it with everything it needs to run: `npm run share`.
// Add `-- --no-build` to zip the last build again.
import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const files = join(root, 'src-tauri/files')
const exe = join(root, 'src-tauri/target/release/hyper-reflector.exe')
const releases = join(root, 'releases')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const name = `Hyper Reflector ${version}`
const staging = join(releases, '.staging')
const zip = join(releases, `${name}.zip`)

/** Online matches start from these, so both players must have them. */
const MATCH_STATES = ['sfiii3nr1', 'vsavj'].map((game) => `savestates/${game}_fbneo.fs`)

const EMU = 'emu/hyper-screw-fbneo'
/** Made while playing or testing on this PC. ROMs must never be shared. Folders themselves stay. */
const LEFT_OUT = [
  new RegExp(`^${EMU}/(roms|recordings|avi|screenshots|neocdiso)/.`),
  new RegExp(`^${EMU}/savestates/.* slot \\d+\\.fs`),
  new RegExp(`^${EMU}/p[12]\\.bat$`),
  /^lua\/.*\/saved\/recordings\/(?!_$|A_Guard_Jump_).+/,
  /^lua\/3rd_training_lua\/saved\/training_settings\.json$/,
  /(^|\/)(hyper_position_replay\.json|\.git|\.gitignore)$/,
]
/** The app and the emulator talk through these. They must exist, but old messages mean nothing. */
const EMPTIED = ['hyper_read_commands.txt', 'hyper_write_commands.txt', 'hyper_track_match.txt']

if (!process.argv.includes('--no-build')) {
  rmSync(exe, { force: true })
  execSync('npx tauri build --no-bundle', { cwd: root, stdio: 'inherit' })
}
if (!existsSync(exe)) throw new Error(`There is no build at ${exe}`)

rmSync(staging, { recursive: true, force: true })
const target = join(staging, name)
mkdirSync(target, { recursive: true })
try {
  cpSync(exe, join(target, 'hyper-reflector.exe'))
  cpSync(files, join(target, 'files'), {
    recursive: true,
    filter: (path) => {
      const inside = relative(files, path).replaceAll('\\', '/')
      return statSync(path).isDirectory() || !LEFT_OUT.some((pattern) => pattern.test(inside))
    },
  })
  for (const state of MATCH_STATES) {
    if (!existsSync(join(target, 'files', EMU, state))) throw new Error(`Online matches need ${state}, which is missing`)
  }
  for (const file of EMPTIED) writeFileSync(join(target, 'files', file), '')

  // Folders on this PC mean nothing on another one.
  const config = join(target, 'files', EMU, 'config/fs-fbneo.ini')
  writeFileSync(config, readFileSync(config, 'latin1').replace(/^(szAppRomPaths\[\d+\]) [A-Z]:\\.*$/gim, '$1 roms\\'), 'latin1')

  rmSync(zip, { force: true })
  // The tar that comes with Windows also makes zip files.
  execFileSync(join(process.env.SystemRoot, 'System32/tar.exe'), ['-a', '-cf', zip, '-C', staging, name], { stdio: 'inherit' })
} finally {
  rmSync(staging, { recursive: true, force: true })
}
console.log(`\nReady to share: ${zip} (${Math.round(statSync(zip).size / 1024 / 1024)} MB)`)
