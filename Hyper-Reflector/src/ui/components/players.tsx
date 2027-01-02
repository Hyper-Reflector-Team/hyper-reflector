import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import type { UserTitleData } from '../../types'
import { CountryFlag } from '../../components/CountryFlag'
import { PlayerName } from '../../components/PlayerName'
import { UserTitle } from '../../components/UserTitle'
import { Avatar } from './Avatar'
import { Row } from './layout'
import { Text } from './text'

const PlayerLine = styled(Row)`
  min-height: 36px;
`

/** Goes around a name that opens something. */
export const NameButton = styled.button`
  display: flex;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { text-decoration: underline; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.accent}; }
`

type PlayerRowProps = {
  name: string
  tag?: string
  avatar?: string | null
  showAvatar?: boolean
  country?: string | null
  away?: boolean
  highlight?: boolean
  /** Makes the name clickable. */
  onOpen?: () => void
  /** Goes right after the name. */
  marks?: ReactNode
  /** Goes on the right: ping, rating, a button or anything else. */
  children?: ReactNode
}

export function PlayerRow({ name, tag, avatar, showAvatar, country, away, highlight, onOpen, marks, children }: PlayerRowProps) {
  const label = <Text truncate bold={highlight} tone={highlight ? 'accent' : away ? 'muted' : 'text'}>{name}</Text>
  return (
    <PlayerLine>
      {showAvatar && <Avatar name={name} src={avatar} size={24} />}
      <CountryFlag code={country} />
      <Row gap="xs" grow>
        <PlayerName name={name} tag={tag}>
          {onOpen ? <NameButton type="button" onClick={onOpen}>{label}</NameButton> : label}
        </PlayerName>
        {marks}
      </Row>
      {children}
    </PlayerLine>
  )
}

const VersusGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  min-height: 34px;

  & > :first-of-type { justify-self: start; max-width: 100%; }
  & > :last-of-type { justify-self: end; max-width: 100%; }
`

type VersusProps = { left: ReactNode; right: ReactNode; className?: string; children: ReactNode }

/** Two equal sides with the children held at the exact center. */
export function Versus({ left, right, className, children }: VersusProps) {
  return (
    <VersusGrid className={className}>
      <div>{left}</div>
      <div>{children}</div>
      <div>{right}</div>
    </VersusGrid>
  )
}

const ScoreGrid = styled.div`
  display: grid;
  grid-template-columns: 2ch 2ch;
  gap: ${({ theme }) => theme.space.sm};
  font-variant-numeric: tabular-nums;

  & > :first-of-type { text-align: right; }
`

export function Score({ left, right }: { left: number; right: number }) {
  return (
    <ScoreGrid>
      <Text bold tone={left > right ? 'accent' : 'text'}>{left}</Text>
      <Text bold tone={right > left ? 'accent' : 'text'}>{right}</Text>
    </ScoreGrid>
  )
}

const AVATAR_SIZE = 36

const MessageBody = styled.div`
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`

type ChatMessageProps = {
  name: string
  tag?: string
  avatar?: string | null
  avatarBadge?: ReactNode
  title?: UserTitleData | null
  time?: ReactNode
  isSelf?: boolean
  badge?: ReactNode
  /** Leaves out the name and picture, for when the message above is from the same person. */
  continued?: boolean
  /** Goes on the right, such as a button. */
  action?: ReactNode
  children: ReactNode
}

export function ChatMessage({ name, tag, avatar, avatarBadge, title, time, isSelf, badge, continued, action, children }: ChatMessageProps) {
  if (continued) {
    return (
      <Row as="article" align="start" gap="md" aria-label={name} style={{ paddingLeft: AVATAR_SIZE + 12 }}>
        <MessageBody title={typeof time === 'string' ? time : undefined}>
          <Text as="div" tone="chatText">{children}</Text>
        </MessageBody>
        {action}
      </Row>
    )
  }
  return (
    <Row as="article" align="start" gap="md">
      <Avatar name={name} src={avatar} size={AVATAR_SIZE} badge={avatarBadge} />
      <MessageBody>
        <Row wrap gap="sm">
          <PlayerName name={name} tag={tag}>
            <Text bold tone={isSelf ? 'nameSelf' : 'nameOther'}>{name}</Text>
          </PlayerName>
          {badge}
          <UserTitle title={title} />
          {time && <Text size="xs" tone="muted">{time}</Text>}
        </Row>
        <Text as="div" tone="chatText">{children}</Text>
      </MessageBody>
      {action}
    </Row>
  )
}
