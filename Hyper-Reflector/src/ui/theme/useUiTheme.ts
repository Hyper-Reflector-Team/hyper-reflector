import { createContext, useContext } from 'react'
import type { ThemeOverrides } from './preference'

type UiThemeControls = {
  themeId: string
  /** Also puts the chat colors back to the ones that go with the theme. */
  setThemeId: (id: string) => void
  /** Leave the value undefined to go back to the theme's own. */
  setOverride: (key: keyof ThemeOverrides, value: string | undefined) => void
}

export const UiThemeContext = createContext<UiThemeControls | null>(null)

export function useUiTheme() {
  const controls = useContext(UiThemeContext)
  if (!controls) throw new Error('useUiTheme must be used inside UiProvider')
  return controls
}
