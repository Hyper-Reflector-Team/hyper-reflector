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

Colors, spacing, corner radius, font and control sizes are in `theme/themes.ts`. A new theme lists only what differs:

```ts
export const grape = createTheme(reflector, {
  id: 'grape',
  name: 'Grape Soda',
  colors: { accent: '#a855f7', accentHover: '#b975f9', onAccent: '#ffffff' },
})
```

Add it to the `themes` list at the bottom of that file and it appears in Settings and in the playground.
In a component, read values with `${({ theme }) => theme.colors.accent}`.

## Where the screens are

- `../components/shell/` has the window layout, main menu and notifications.
- `../components/lobby/` has the lobby list, player rows and chat box.
- `../pages/` has one file for each page.
