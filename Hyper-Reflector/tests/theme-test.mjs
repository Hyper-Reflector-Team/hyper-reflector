import assert from 'node:assert'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './themes'; export * from './color'; export * from '../../chatColors'",
    resolveDir: fileURLToPath(new URL('../src/ui/theme', import.meta.url)),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const { CHAT_COLORS, themes, contrast, mix, readableOn } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`)

test('mixes colors and picks readable text', () => {
  assert.equal(mix('#000000', '#ffffff', 0), '#000000')
  assert.equal(mix('#000000', '#ffffff', 1), '#ffffff')
  assert.equal(mix('#000000', '#0a0a0a', 0.5), '#050505')
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21)
  assert.equal(readableOn('#111111'), '#ffffff')
})

for (const { name, scheme, palette, colors } of themes) {
  test(`${name} has six colors and readable text`, () => {
    assert.equal(Object.keys(palette).length, 6)
    for (const color of Object.values(palette)) assert.match(color, /^#[0-9a-f]{6}$/)
    const check = (label, text, fill, least) => {
      const value = contrast(text, fill)
      assert.ok(value >= least, `${label} is ${value.toFixed(1)}, needs ${least}`)
    }
    for (const fill of ['background', 'panel', 'raised']) {
      check(`text on ${fill}`, colors.text, colors[fill], 7)
      check(`muted on ${fill}`, colors.muted, colors[fill], 4)
    }
    for (const tone of ['good', 'warn', 'serious', 'bad']) check(`${tone} on panel`, colors[tone], colors.panel, 4)
    check('accent on panel', colors.accent, colors.panel, 3)
    const { text, names } = CHAT_COLORS[scheme]
    for (const option of [...text, ...names]) {
      for (const fill of ['background', 'panel']) check(`${option.name} on ${fill}`, option.color, colors[fill], 4)
    }
    check('main button', colors.onAccent, colors.accent, 4.5)
    check('hovered main button', colors.onAccent, colors.accentHover, 4.5)
  })
}
