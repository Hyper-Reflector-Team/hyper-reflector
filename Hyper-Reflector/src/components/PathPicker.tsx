import type { ReactNode } from 'react'
import { FolderOpen } from 'lucide-react'
import { Button, Row, Stack, Text } from '../ui'

type PathPickerProps = {
  /** Needed when several sit in one panel. */
  label?: string
  path: string
  browseLabel: string
  onBrowse: () => void
  /** Extra buttons beside the browse button. */
  children?: ReactNode
}

export function PathPicker({ label, path, browseLabel, onBrowse, children }: PathPickerProps) {
  return (
    <Row wrap justify="space-between" gap="md">
      <Stack gap="xs" style={{ flex: '1 1 240px' }}>
        {label && <Text as="p">{label}</Text>}
        <Text as="p" size="sm" tone="muted" mono style={{ overflowWrap: 'anywhere' }}>{path}</Text>
      </Stack>
      <Row wrap>
        {children}
        <Button
          type="button"
          size="sm"
          aria-label={label && `${label}: ${browseLabel}`}
          onClick={onBrowse}
        >
          <FolderOpen size={13} /> {browseLabel}
        </Button>
      </Row>
    </Row>
  )
}
