import { type ReactNode } from 'react'
import { Button } from '../../ui'
import { useCopy } from '../../hooks/useCopy'

type CopyButtonProps = { text: string; label: ReactNode; copiedLabel: ReactNode; icon?: ReactNode; title?: string; onFail: () => void }

/** Keeps its width when the label changes. */
export function CopyButton({ text, label, copiedLabel, icon, title, onFail }: CopyButtonProps) {
  const { copied, copy } = useCopy(onFail)
  return (
    <Button type="button" title={title} onClick={() => void copy(text)}>
      {icon}
      <span style={{ display: 'grid', justifyItems: 'center' }}>
        <span style={{ gridArea: '1 / 1', visibility: copied ? 'hidden' : 'visible' }}>{label}</span>
        <span style={{ gridArea: '1 / 1', visibility: copied ? 'visible' : 'hidden' }}>{copiedLabel}</span>
      </span>
    </Button>
  )
}
