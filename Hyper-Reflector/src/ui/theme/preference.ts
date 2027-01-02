import type { UiTheme } from './createTheme'
import { themes } from './themes'

const STORAGE_KEY = 'v2_theme_pref'

export type ThemeOverrides = {
  chatText?: string
  nameSelf?: string
  nameOther?: string
  patternOpacity?: string
}

export type ThemePreference = { id: string; overrides: ThemeOverrides }

export function loadThemePreference(): ThemePreference {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof saved?.id === 'string') {
      const custom = saved.overrides ?? {}
      return {
        id: saved.id,
        overrides: {
          chatText: custom.chatText ?? custom['--v2-chat-msg'],
          nameSelf: custom.nameSelf ?? custom['--v2-name-self'],
          nameOther: custom.nameOther ?? custom['--v2-name-other'],
          patternOpacity: custom.patternOpacity ?? custom['--v2-pattern-opacity'],
        },
      }
    }
  } catch (err) {
    console.warn('Could not read the saved theme', err)
  }
  return { id: themes[0].id, overrides: {} }
}

export function saveThemePreference(preference: ThemePreference) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preference))
  } catch (err) {
    console.warn('Could not save the theme', err)
  }
}

export function resolveTheme({ id, overrides }: ThemePreference): UiTheme {
  const theme = themes.find((option) => option.id === id) ?? themes[0]
  const { patternOpacity, chatText, nameSelf, nameOther } = overrides
  const { colors, pattern } = theme
  return {
    ...theme,
    colors: {
      ...colors,
      chatText: chatText ?? colors.chatText,
      nameSelf: nameSelf ?? colors.nameSelf,
      nameOther: nameOther ?? colors.nameOther,
    },
    pattern: { ...pattern, opacity: patternOpacity === undefined ? pattern.opacity : Number(patternOpacity) },
  }
}
