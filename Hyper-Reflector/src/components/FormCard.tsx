import type { ReactNode } from 'react'
import { Centered, Panel, Stack, Text } from '../ui'

type FormCardProps = { title: string; subtitle: string; width?: number; children: ReactNode }

export function FormCard({ title, subtitle, width = 340, children }: FormCardProps) {
  return (
    <Centered>
      <Panel style={{ width, maxWidth: '100%', overflow: 'visible' }}>
        <Stack pad="xl" gap="lg">
          <div>
            <Text as="h1" size="xl" bold>{title}</Text>
            <Text as="p" tone="muted">{subtitle}</Text>
          </div>
          {children}
        </Stack>
      </Panel>
    </Centered>
  )
}
