import type { ReactNode } from 'react'
import { Centered, Heading, Panel, Stack, Text } from '../ui'

type FormCardProps = { title: string; subtitle: string; children: ReactNode }

export function FormCard({ title, subtitle, children }: FormCardProps) {
  return (
    <Centered>
      <Panel style={{ width: 380, maxWidth: '100%', overflow: 'visible' }}>
        <Stack pad="lg" gap="lg">
          <div>
            <Heading as="h1">{title}</Heading>
            <Text as="p" tone="muted">{subtitle}</Text>
          </div>
          {children}
        </Stack>
      </Panel>
    </Centered>
  )
}
