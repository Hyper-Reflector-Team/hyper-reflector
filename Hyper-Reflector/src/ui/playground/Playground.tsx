import { useState } from 'react'
import { Panel, Row, Select, Spacer, Stack, Tabs, TiledBackground, UiProvider, themes, useUiTheme } from '..'
import { Gallery } from './Gallery'
import { Sandbox } from './Sandbox'

type View = 'sandbox' | 'components'

function Workspace() {
  const [view, setView] = useState<View>(location.hash === '#components' ? 'components' : 'sandbox')
  const { themeId, setThemeId } = useUiTheme()

  const show = (next: View) => {
    location.hash = next
    setView(next)
  }

  return (
    <TiledBackground>
      <Stack pad="sm" style={{ height: '100%' }}>
        <Panel>
          <Row pad="xs">
            <Tabs
              label="Playground"
              active={view}
              onChange={show}
              items={[{ id: 'sandbox', label: 'Sandbox' }, { id: 'components', label: 'Components' }]}
            />
            <Spacer />
            {themes.length > 1 && (
              <Select
                aria-label="Theme"
                value={themeId}
                onChange={(e) => setThemeId(e.target.value)}
                style={{ width: 180 }}
              >
                {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            )}
          </Row>
        </Panel>
        {view === 'sandbox' ? <Sandbox /> : <Gallery />}
      </Stack>
    </TiledBackground>
  )
}

export function Playground() {
  return (
    <UiProvider>
      <Workspace />
    </UiProvider>
  )
}
