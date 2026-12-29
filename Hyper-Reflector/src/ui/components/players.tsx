import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import type { UserTitleData } from '../../types'
import { CountryFlag } from '../../components/CountryFlag'
import { UserTitle } from '../../components/UserTitle'
import { Avatar } from './Avatar'
import { Row } from './layout'
import { Text } from './text'

const PlayerLine = styled(Row)`
  min-height: 36px;
`

type PlayerRowProps = {
  name: string
  avatar?: string | null
  showAvatar?: boolean
  country?: string | null
  away?: boolean
  /** Goes on the right: ping, rating, a button or anything else. */
  children?: ReactNode
}

export function PlayerRow({ name, avatar, showAvatar, country, away, children }: PlayerRowProps) {
  return (
    <PlayerLine>
      {showAvatar && <Avatar name={name} src={avatar} size={24} />}
      <CountryFlag code={country} />
      <Text truncate tone={away ? 'muted' : 'text'} style={{ flex: 1 }}>
        {name}
      </Text>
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

type VersusProps = { left: ReactNode; right: ReactNode; children: ReactNode }

/** Two equal sides with the children held at the exact center. */
export function Versus({ left, right, children }: VersusProps) {
  return (
    <VersusGrid>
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

const MessageBody = styled.div`
  min-width: 0;
  overflow-wrap: anywhere;
`

type ChatMessageProps = {
  name: string
  avatar?: string | null
  title?: UserTitleData | null
  time?: ReactNode
  isSelf?: boolean
  children: ReactNode
}

export function ChatMessage({ name, avatar, title, time, isSelf, children }: ChatMessageProps) {
  return (
    <Row as="article" align="start" gap="md">
      <Avatar name={name} src={avatar} />
      <MessageBody>
        <Row wrap gap="sm">
          <Text bold tone={isSelf ? 'nameSelf' : 'nameOther'}>{name}</Text>
          <UserTitle title={title} />
          {time && <Text size="xs" tone="muted">{time}</Text>}
        </Row>
        <Text as="div" tone="chatText">{children}</Text>
      </MessageBody>
    </Row>
  )
}
