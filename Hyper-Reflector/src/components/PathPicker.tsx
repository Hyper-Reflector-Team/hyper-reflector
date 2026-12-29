import type { ReactNode } from 'react'
import { FolderOpen } from 'lucide-react'
import { Button, Row, Stack, Text } from '../ui'

type PathPickerProps = {
  path: string
  browseLabel: string
  onBrowse: () => void
  /** Extra buttons beside the browse button. */
  children?: ReactNode
}

export function PathPicker({ path, browseLabel, onBrowse, children }: PathPickerProps) {
  return (
    <Stack>
      <Text as="p" size="sm" tone="muted" mono>{path}</Text>
      <Row wrap>
        <Button type="button" size="sm" onClick={onBrowse}>
          <FolderOpen size={13} /> {browseLabel}
        </Button>
        {children}
      </Row>
    </Stack>
  )
}
