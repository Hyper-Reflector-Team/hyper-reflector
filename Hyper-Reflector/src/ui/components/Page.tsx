import type { ReactNode } from 'react'
import styled from '@emotion/styled'

const Scroller = styled.div`
  height: 100%;
  overflow-y: auto;
  scrollbar-gutter: stable both-edges;
`

const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  margin: 0 auto;
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md} ${({ theme }) => theme.space.xl};
`

/** A scrolling page with its content held to a readable width. */
export function Page({ width = 720, children }: { width?: number; children: ReactNode }) {
  return (
    <Scroller>
      <Content style={{ maxWidth: width }}>{children}</Content>
    </Scroller>
  )
}

/** Holds one thing, such as a message or a sign-in box, in the middle of the space. */
export const Centered = styled.div`
  display: flex;
  height: 100%;
  overflow-y: auto;
  padding: ${({ theme }) => theme.space.lg};

  & > * { margin: auto; }
`
