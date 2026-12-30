import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
import { Button } from './Button'

const Bar = styled('nav', ownProps('itemWidth'))<{ itemWidth?: string }>`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: ${({ itemWidth = '1fr' }) => itemWidth};
  gap: 2px;
  width: max-content;
  max-width: 100%;
`

type TabsProps<T extends string> = {
  label: string
  items: { id: T; label: ReactNode; disabled?: boolean }[]
  /** Null when none of them is showing. */
  active: T | null
  onChange: (id: T) => void
  size?: 'sm' | 'md' | 'lg'
  /** Any CSS width. Every tab is as wide as the widest one when left out. */
  itemWidth?: string
}

/** Works as the main menu or as tabs inside a panel. */
export function Tabs<T extends string>({ label, items, active, onChange, size, itemWidth }: TabsProps<T>) {
  return (
    <Bar aria-label={label} itemWidth={itemWidth}>
      {items.map((item) => (
        <Button
          key={item.id}
          type="button"
          size={size}
          variant={item.id === active ? 'primary' : 'ghost'}
          aria-current={item.id === active ? 'page' : undefined}
          disabled={item.disabled}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </Button>
      ))}
    </Bar>
  )
}
