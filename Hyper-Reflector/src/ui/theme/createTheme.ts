export type UiTheme = {
  id: string
  name: string
  scheme: 'dark' | 'light'
  colors: {
    background: string
    panel: string
    raised: string
    raisedHover: string
    border: string
    text: string
    muted: string
    accent: string
    accentHover: string
    onAccent: string
    good: string
    warn: string
    bad: string
    onStatus: string
    overlay: string
    chatText: string
    nameSelf: string
    nameOther: string
  }
  space: { none: string; xs: string; sm: string; md: string; lg: string; xl: string }
  radius: { sm: string; md: string; lg: string; full: string }
  font: {
    family: string
    size: { xs: string; sm: string; md: string; lg: string; xl: string }
    weight: { normal: number; medium: number; bold: number }
  }
  control: { sm: string; md: string; lg: string }
  pattern: { opacity: number; filter: string; blend: string }
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

export type ThemeChanges = DeepPartial<Omit<UiTheme, 'id' | 'name'>> & Pick<UiTheme, 'id' | 'name'>

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function merge<T extends object>(base: T, changes: object): T {
  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) continue
    const current = result[key]
    result[key] = isGroup(current) && isGroup(value) ? merge(current, value) : value
  }
  return result as T
}

export function createTheme(base: UiTheme, changes: ThemeChanges): UiTheme {
  return merge(base, changes)
}
