import styled from '@emotion/styled'
import type { UserTitleData } from '../types'

const Tag = styled.span`
  display: inline-block;
  flex-shrink: 0;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 11px;
  line-height: 1.5;
  white-space: nowrap;
`

type UserTitleProps = { title?: UserTitleData | null; size?: 'xs' | 'sm' }

export function UserTitle({ title, size = 'xs' }: UserTitleProps) {
  if (!title?.title) return null
  return (
    <Tag
      style={{
        background: title.bgColor || undefined,
        color: title.color || undefined,
        borderColor: title.border || undefined,
        fontSize: size === 'sm' ? 13 : undefined,
      }}
    >
      {title.title}
    </Tag>
  )
}
