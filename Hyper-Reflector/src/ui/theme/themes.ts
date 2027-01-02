import { createTheme, type UiTheme } from './createTheme'

/** To add a theme, copy one of these and change its six colors. The first one is the default. */
export const themes: UiTheme[] = [
  createTheme({
    id: 'reflector',
    name: 'Reflector',
    palette: {
      background: '#09090b',
      panel: '#111114',
      raised: '#1d1c21',
      text: '#e9e7ec',
      muted: '#a5a1ac',
      accent: '#ff6cec',
    },
  }),
  createTheme({
    id: 'orange',
    name: 'Orange Soda',
    palette: {
      background: '#111827',
      panel: '#1f2937',
      raised: '#374151',
      text: '#f9fafb',
      muted: '#9ca3af',
      accent: '#f97316',
    },
  }),
  createTheme({
    id: 'grape',
    name: 'Grape Soda',
    palette: {
      background: '#0d0a1e',
      panel: '#1a1035',
      raised: '#2d1f56',
      text: '#ede9fe',
      muted: '#9d87c3',
      accent: '#a855f7',
    },
  }),
  createTheme({
    id: 'waves',
    name: 'Waves',
    palette: {
      background: '#050f10',
      panel: '#0a1f21',
      raised: '#112d30',
      text: '#e0fdfa',
      muted: '#6ea8a4',
      accent: '#14b8a6',
    },
  }),
  createTheme({
    id: 'strawberry',
    name: 'Strawwwmmberry',
    palette: {
      background: '#0f0408',
      panel: '#1c060f',
      raised: '#2a0d1a',
      text: '#fef2f2',
      muted: '#a07080',
      accent: '#e11d48',
    },
  }),
  createTheme({
    id: 'toxic-waste',
    name: 'Toxic Waste',
    palette: {
      background: '#060c04',
      panel: '#0d1a08',
      raised: '#152b0d',
      text: '#d8f0a0',
      muted: '#7f9a52',
      accent: '#a8d400',
    },
  }),
  createTheme({
    id: 'space',
    name: 'Space',
    palette: {
      background: '#03010a',
      panel: '#080516',
      raised: '#100c24',
      text: '#eef2ff',
      muted: '#7878a8',
      accent: '#5f62f0',
    },
  }),
  createTheme({
    id: 'cassette-futurism',
    name: 'Cassette Futurism',
    scheme: 'light',
    palette: {
      background: '#e8e0d0',
      panel: '#dfd6c4',
      raised: '#e8e0d0',
      text: '#18130e',
      muted: '#4a3f35',
      accent: '#c93800',
    },
  }),
  createTheme({
    id: 'nostromo',
    name: 'Nostromo',
    palette: {
      background: '#06080a',
      panel: '#0c1214',
      raised: '#141e22',
      text: '#c4a36a',
      muted: '#7f9184',
      accent: '#cf6d27',
    },
  }),
]
