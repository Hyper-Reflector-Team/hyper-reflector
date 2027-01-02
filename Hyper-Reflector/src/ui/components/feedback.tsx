import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
import { Row, Stack } from './layout'
import { Panel } from './Panel'
import { Text, type Tone } from './text'

const spin = keyframes`
  to { transform: rotate(360deg); }
`

const Ring = styled.span`
  display: block;
  flex-shrink: 0;
  border: 2px solid ${({ theme }) => theme.colors.accent};
  border-top-color: transparent;
  border-radius: 50%;
  animation: ${spin} 1s linear infinite;
`

const Center = styled.div`
  display: flex;
  justify-content: center;
  padding: ${({ theme }) => theme.space.md};
`

export function Spinner({ size = 24, inline }: { size?: number; inline?: boolean }) {
  const ring = <Ring aria-hidden="true" style={{ width: size, height: size }} />
  return inline ? ring : <Center>{ring}</Center>
}

const pulse = keyframes`
  50% { opacity: 0.35; }
`

export const StatusDot = styled('span', ownProps('tone', 'pulsing'))<{ tone: Tone; pulsing?: boolean }>`
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: ${({ theme, tone }) => theme.colors[tone]};
  animation: ${({ pulsing }) => (pulsing ? pulse : 'none')} 1.5s ease-in-out infinite;
`

/** Shown where a list would be when there is nothing in it. */
export function EmptyText({ children }: { children: React.ReactNode }) {
  return (
    <Stack align="center" pad="xl">
      <Text tone="muted" style={{ textAlign: 'center' }}>{children}</Text>
    </Stack>
  )
}

const Bar = styled(Panel)`
  flex-shrink: 0;
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.lg};
`

/** A thin bar across the whole page. */
export function StatusBar({ action, children }: { action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Bar role="status">
      <Row justify="space-between" style={{ minHeight: 26 }}>
        <Row>{children}</Row>
        {action}
      </Row>
    </Bar>
  )
}

type NoticeProps = { tone: Tone; action?: React.ReactNode; children: React.ReactNode }

/** A bar for something that affects the whole page. */
export function Notice({ tone, action, children }: NoticeProps) {
  return (
    <StatusBar action={action}>
      <StatusDot tone={tone} />
      <Text size="sm">{children}</Text>
    </StatusBar>
  )
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <Text as="p" role="alert" size="sm" tone="bad" style={{ overflowWrap: 'anywhere' }}>{children}</Text>
}

const Track = styled.div`
  width: 100%;
  height: 6px;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.raised};
  border-radius: ${({ theme }) => theme.radius.full};
`

const Fill = styled.div`
  height: 100%;
  background: ${({ theme }) => theme.colors.accent};
  border-radius: inherit;
`

/** The value goes from 0 to 1. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <Track role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <Fill style={{ width: `${value * 100}%` }} />
    </Track>
  )
}
