import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
import { Row } from './layout'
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

type NoticeProps = { tone: Tone; action?: React.ReactNode; children: React.ReactNode }

/** A bar for something that affects the whole page. */
export function Notice({ tone, action, children }: NoticeProps) {
  return (
    <Panel role="status" style={{ flexShrink: 0, padding: '6px 12px' }}>
      <Row justify="space-between">
        <Row style={{ minWidth: 0 }}>
          <StatusDot tone={tone} />
          <Text size="sm">{children}</Text>
        </Row>
        {action}
      </Row>
    </Panel>
  )
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <Text as="p" role="alert" size="sm" tone="bad" style={{ overflowWrap: 'anywhere' }}>{children}</Text>
}
