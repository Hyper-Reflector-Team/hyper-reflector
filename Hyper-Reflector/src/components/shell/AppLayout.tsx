import type { ReactNode } from 'react'
import { Grid, Stack } from '../../ui'

type AppLayoutProps = { menu: ReactNode; notice?: ReactNode; sidebar?: ReactNode; children: ReactNode }

export function AppLayout({ menu, notice, sidebar, children }: AppLayoutProps) {
  return (
    <Stack pad="md" gap="md" style={{ height: '100%' }}>
      {menu}
      {notice}
      <Grid as="main" columns={sidebar ? '190px 1fr' : '1fr'} grow style={{ gridTemplateRows: 'minmax(0, 1fr)' }}>
        {sidebar}
        {children}
      </Grid>
    </Stack>
  )
}
