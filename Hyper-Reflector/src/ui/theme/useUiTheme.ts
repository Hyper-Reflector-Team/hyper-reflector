import { createContext, useContext } from 'react'
import type { ThemeOverrides } from './preference'

type UiThemeControls = {
  themeId: string
  setThemeId: (id: string) => void
  setOverride: (key: keyof ThemeOverrides, value: string) => void
}

export const UiThemeContext = createContext<UiThemeControls | null>(null)

export function useUiTheme() {
  const controls = useContext(UiThemeContext)
  if (!controls) throw new Error('useUiTheme must be used inside UiProvider')
  return controls
}
