import { mix, readableOn } from './color'

/** The only colors a theme picks for itself, as #rrggbb. */
export type Palette = {
  background: string
  panel: string
  /** Buttons, text boxes and highlighted rows. */
  raised: string
  text: string
  muted: string
  accent: string
}

type StatusColors = {
  /** Green */
  good: string
  /** Yellow */
  warn: string
  /** Orange */
  serious: string
  /** Red */
  bad: string
}

export type UiTheme = {
  id: string
  name: string
  scheme: 'dark' | 'light'
  palette: Palette
  colors: Palette & StatusColors & {
    raisedHover: string
    border: string
    accentHover: string
    onAccent: string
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
    size: { xs: string; sm: string; md: string; lg: string; xl: string; xxl: string }
    weight: { normal: number; medium: number; bold: number }
  }
  control: { sm: string; md: string; lg: string }
  pattern: { opacity: number; filter: string; blend: string }
}

const STATUS: Record<UiTheme['scheme'], StatusColors> = {
  dark: { good: '#84cc9a', warn: '#e6cb5c', serious: '#f0984f', bad: '#f0787f' },
  light: { good: '#2c6e45', warn: '#755900', serious: '#a14400', bad: '#b3261e' },
}

const SHARED = {
  space: { none: '0', xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' },
  radius: { sm: '6px', md: '8px', lg: '12px', full: '999px' },
  font: {
    family: 'ui-sans-serif, system-ui, sans-serif',
    size: { xs: '12px', sm: '13px', md: '14px', lg: '16px', xl: '22px', xxl: '30px' },
    weight: { normal: 400, medium: 500, bold: 600 },
  },
  control: { sm: '26px', md: '34px', lg: '40px' },
}

const PATTERN = {
  dark: { opacity: 0.4, filter: 'none', blend: 'normal' },
  light: { opacity: 0.4, filter: 'invert(1) contrast(32)', blend: 'darken' },
}

type ThemeOptions = { id: string; name: string; scheme?: UiTheme['scheme']; palette: Palette }

/** Works out every other color from the palette. */
export function createTheme({ id, name, scheme = 'dark', palette }: ThemeOptions): UiTheme {
  const { panel, raised, text, accent } = palette
  const status = STATUS[scheme]
  const onAccent = readableOn(accent)
  return {
    ...SHARED,
    id,
    name,
    scheme,
    palette,
    pattern: PATTERN[scheme],
    colors: {
      ...palette,
      ...status,
      raisedHover: mix(raised, text, 0.08),
      border: mix(panel, text, 0.1),
      // Away from the text on it, so hovering never makes a button harder to read.
      accentHover: mix(accent, onAccent === '#ffffff' ? '#000000' : '#ffffff', 0.15),
      onAccent,
      onStatus: readableOn(status.bad),
      overlay: 'rgba(0, 0, 0, 0.65)',
      chatText: text,
      nameSelf: accent,
      nameOther: text,
    },
  }
}
