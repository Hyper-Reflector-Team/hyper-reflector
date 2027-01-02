type Rgb = [number, number, number]

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

/** Moves a #rrggbb color towards another one. An amount of 0 keeps it and 1 replaces it. */
export function mix(from: string, to: string, amount: number): string {
  const target = toRgb(to)
  return `#${toRgb(from)
    .map((value, i) => Math.round(value + (target[i] - value) * amount).toString(16).padStart(2, '0'))
    .join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((value) => {
    const part = value / 255
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** From 1 (the same color) to 21 (black on white). Small text needs about 4.5. */
export function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const DARK = '#0c0b0e'
const LIGHT = '#ffffff'

/** The easier to read of dark and light text on a filled color. */
export function readableOn(fill: string): string {
  return contrast(DARK, fill) >= contrast(LIGHT, fill) ? DARK : LIGHT
}
