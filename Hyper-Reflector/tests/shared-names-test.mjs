import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/utils/sharedNames.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
})
const { findSharedNames } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`)
const shared = (...players) => [...findSharedNames(players.map(([uid, userName]) => ({ uid, userName })))].sort().join()

test('finds players whose names look the same', () => {
  assert.equal(shared(['a', 'Dustin'], ['b', 'Dustin'], ['c', 'Kuro']), 'a,b')
  assert.equal(shared(['a', 'Dustin'], ['b', 'dust1n'], ['c', 'Dus tin'], ['d', 'DustIn_']), 'a,b,c,d')
  assert.equal(shared(['a', 'Bob'], ['b', 'B0b']), 'a,b')
})

test('one player does not share a name with themselves', () => {
  assert.equal(shared(['a', 'Dustin'], ['a', 'Dustin'], ['b', 'Justin']), '')
  assert.equal(shared([undefined, 'Dustin'], ['a', 'Dustin'], ['b', undefined]), '')
})
