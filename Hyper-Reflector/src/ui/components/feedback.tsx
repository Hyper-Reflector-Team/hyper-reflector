import { keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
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

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <Text as="p" role="alert" size="sm" tone="bad" style={{ overflowWrap: 'anywhere' }}>{children}</Text>
}
