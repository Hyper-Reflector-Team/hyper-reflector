import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import { Button } from './Button'

const Bar = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
`

type TabsProps<T extends string> = {
  label: string
  items: { id: T; label: ReactNode; disabled?: boolean }[]
  active: T
  onChange: (id: T) => void
  size?: 'sm' | 'md' | 'lg'
}

/** Works as the main menu or as tabs inside a panel. */
export function Tabs<T extends string>({ label, items, active, onChange, size }: TabsProps<T>) {
  return (
    <Bar aria-label={label}>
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
