import type { UiTheme } from './ui/theme/createTheme'

export type ChatColor = { name: string; color: string }

type ChatColors = { text: ChatColor[]; names: ChatColor[] }

/** Offered next to the theme's own color. Every one has to be readable on all themes of that scheme. */
export const CHAT_COLORS: Record<UiTheme['scheme'], ChatColors> = {
  dark: {
    text: [
      { name: 'Lavender', color: '#d9ccf5' },
      { name: 'Mint', color: '#c3f0d8' },
      { name: 'Cream', color: '#fbeebb' },
    ],
    names: [
      { name: 'Blue', color: '#60a5fa' },
      { name: 'Green', color: '#34d399' },
      { name: 'Yellow', color: '#facc15' },
      { name: 'Orange', color: '#fb923c' },
      { name: 'Purple', color: '#c084fc' },
    ],
  },
  light: {
    text: [
      { name: 'Navy', color: '#1e3a5f' },
      { name: 'Forest', color: '#1f4d2e' },
      { name: 'Brown', color: '#5a3410' },
    ],
    names: [
      { name: 'Blue', color: '#1d4ed8' },
      { name: 'Green', color: '#065f46' },
      { name: 'Yellow', color: '#755900' },
      { name: 'Pink', color: '#9d174d' },
      { name: 'Purple', color: '#6d28d9' },
    ],
  },
}
