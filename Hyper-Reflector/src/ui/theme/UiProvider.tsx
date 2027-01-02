import { useMemo, useState, type ReactNode } from 'react'
import { ThemeProvider } from '@emotion/react'
import styled from '@emotion/styled'
import { loadThemePreference, resolveTheme, saveThemePreference, type ThemePreference } from './preference'
import { UiThemeContext } from './useUiTheme'

const Root = styled.div`
  height: 100vh;
  color-scheme: ${({ theme }) => theme.scheme};
  background: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.font.family};
  font-size: ${({ theme }) => theme.font.size.md};
  line-height: 1.45;

  * {
    scrollbar-width: thin;
    scrollbar-color: ${({ theme }) => theme.colors.border} transparent;
  }
`

export function UiProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState(loadThemePreference)
  const theme = useMemo(() => resolveTheme(preference), [preference])

  const update = (next: ThemePreference) => {
    setPreference(next)
    saveThemePreference(next)
  }

  return (
    <UiThemeContext.Provider
      value={{
        themeId: theme.id,
        setThemeId: (id) => update({ id, overrides: { patternOpacity: preference.overrides.patternOpacity } }),
        setOverride: (key, value) =>
          update({ ...preference, overrides: { ...preference.overrides, [key]: value } }),
      }}
    >
      <ThemeProvider theme={theme}>
        <Root>{children}</Root>
      </ThemeProvider>
    </UiThemeContext.Provider>
  )
}
