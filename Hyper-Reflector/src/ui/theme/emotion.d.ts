import '@emotion/react'
import type { UiTheme } from './createTheme'

declare module '@emotion/react' {
  export interface Theme extends UiTheme {}
}
