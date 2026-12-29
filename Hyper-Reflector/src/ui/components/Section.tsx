import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react'
import { Stack } from './layout'

const Box = styled.section`
  flex-shrink: 0;
  min-width: 0;
  background: ${({ theme }) => theme.colors.panel};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 42px;
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
`

const Title = styled.h2`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  font-size: ${({ theme }) => theme.font.size.md};
  font-weight: ${({ theme }) => theme.font.weight.bold};

  svg { color: ${({ theme }) => theme.colors.muted}; }

  button {
    display: inherit;
    align-items: inherit;
    gap: inherit;
    padding: ${({ theme }) => theme.space.xs} 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
`

const Body = styled(Stack)`
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md} ${({ theme }) => theme.space.md};
`

type SectionProps = {
  title: ReactNode
  icon?: LucideIcon
  /** Right side of the title row. */
  accessory?: ReactNode
  /** Set both to make the section fold away. */
  open?: boolean
  onToggle?: () => void
  children?: ReactNode
}

export function Section({ title, icon: Icon, accessory, open = true, onToggle, children }: SectionProps) {
  const label = (
    <>
      {Icon && <Icon size={14} />}
      {title}
    </>
  )
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <Box>
      <Header>
        <Title>
          {onToggle ? (
            <button type="button" aria-expanded={open} onClick={onToggle}>
              {label}
              <Chevron size={14} />
            </button>
          ) : (
            label
          )}
        </Title>
        {accessory}
      </Header>
      {open && children && <Body gap="md">{children}</Body>}
    </Box>
  )
}
