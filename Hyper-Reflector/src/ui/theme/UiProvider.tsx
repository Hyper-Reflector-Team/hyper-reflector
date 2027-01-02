import { useMemo, useState, type ReactNode } from 'react'
import { ThemeProvider } from '@emotion/react'
import styled from '@emotion/styled'
import { loadThemePreference, resolveTheme, saveThemePreference, type ThemePreference } from './preference'
import { ownProps } from './ownProps'
import { UiThemeContext } from './useUiTheme'

const Root = styled('div', ownProps('isClear'))<{ isClear?: boolean }>`
  height: 100vh;
  /* Leaves out what the bars of a phone's browser cover. */
  height: 100dvh;
  color-scheme: ${({ theme }) => theme.scheme};
  background: ${({ theme, isClear }) => (isClear ? 'transparent' : theme.colors.background)};
  color: ${({ theme }) => theme.colors.text};
  font-family: ${({ theme }) => theme.font.family};
  font-size: ${({ theme }) => theme.font.size.md};
  line-height: 1.45;

  * {
    scrollbar-width: thin;
    scrollbar-color: ${({ theme }) => theme.colors.border} transparent;
  }
`

/** `isClear` leaves out the background, for a page that is shown on top of something else. */
export function UiProvider({ children, isClear }: { children: ReactNode; isClear?: boolean }) {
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
        <Root isClear={isClear}>{children}</Root>
      </ThemeProvider>
    </UiThemeContext.Provider>
  )
}
