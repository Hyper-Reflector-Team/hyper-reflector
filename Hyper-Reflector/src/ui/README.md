# UI kit

Building blocks for every screen in the app, written with Emotion styled components.

Run `npm run dev` and open http://127.0.0.1:1420/ui.html. Changes appear as you save.

- **Sandbox** is `playground/Sandbox.tsx`. Arrange components there to try a layout.
- **Components** shows every component and its options.

`ui.html` is only served in development and is not part of the built app.

## Change a component

Each one lives in `components/`. Edit its CSS there and it changes everywhere.

For a one-off variation, extend it:

```tsx
const WideButton = styled(Button)`
  min-width: 200px;
`
```

Tailwind classes do not override a component's own styles, so use `styled()` or `style` for that.

## Change or add a theme

Themes are in `theme/themes.ts`. Each one is a name and six colors, written as `#rrggbb`:

```ts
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
```

Borders, hover colors and the text on main buttons are worked out from those in `theme/createTheme.ts`. The status
colors (`good` green, `warn` yellow, `serious` orange, `bad` red), spacing, corner radius, font and control sizes are
there too, shared by every theme. Add `scheme: 'light'` for a light theme. `npm test` checks that text is readable.

Add it to the `themes` list and it appears in Settings and in the playground.
In a component, read values with `${({ theme }) => theme.colors.accent}`.

## Where the screens are

- `../components/shell/` has the window layout, main menu and notifications.
- `../components/lobby/` has the lobby list, player rows and chat box.
- `../pages/` has one file for each page.
