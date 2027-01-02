import type { ReactNode } from 'react'
import styled from '@emotion/styled'
import { ArrowLeft } from 'lucide-react'
import { PHONE } from '../theme/screens'
import { IconButton } from './Button'
import { Row } from './layout'
import { Heading } from './text'

const PAGE_WIDTH = 940

const Frame = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  height: 100%;
  min-height: 0;

  /* The header scrolls away too, because there is no room to spare. */
  ${PHONE} {
    overflow-y: auto;
    padding: 0 ${({ theme }) => theme.space.md};
  }
`

const Scroller = styled.div`
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable both-edges;

  ${PHONE} {
    flex: none;
    height: auto;
    overflow: visible;
    scrollbar-gutter: auto;
  }
`

// Keeps the same space free for a scrollbar as the content below, so their edges line up.
const HeaderSlot = styled.header`
  flex-shrink: 0;
  overflow: hidden;
  scrollbar-gutter: stable both-edges;

  ${PHONE} {
    scrollbar-gutter: auto;
  }
`

const HeaderRow = styled(Row)`
  max-width: ${PAGE_WIDTH}px;
  min-height: 42px;
  margin: 0 auto;
`

const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  max-width: ${PAGE_WIDTH}px;
  margin: 0 auto;
  padding-bottom: ${({ theme }) => theme.space.xl};
`

type PageHeaderProps = {
  title: string
  /** For a page about one thing, such as a tournament. */
  largeTitle?: boolean
  /** Sits beside the title, such as a status or an edit button. */
  titleExtra?: ReactNode
  onBack?: () => void
  backLabel?: string
  /** Right side: tabs first, then buttons. */
  children?: ReactNode
}

export function PageHeader({ title, largeTitle, titleExtra, onBack, backLabel, children }: PageHeaderProps) {
  return (
    <HeaderSlot>
      <HeaderRow wrap justify="space-between">
        <Row>
          {onBack && (
            <IconButton type="button" title={backLabel} aria-label={backLabel} onClick={onBack}>
              <ArrowLeft size={16} />
            </IconButton>
          )}
          <Heading as="h1" large={largeTitle}>{title}</Heading>
          {titleExtra}
        </Row>
        {children && <Row wrap>{children}</Row>}
      </HeaderRow>
    </HeaderSlot>
  )
}

/** The scrolling part of a page. Use it alone when several views share one PageHeader. */
export function PageBody({ children }: { children: ReactNode }) {
  return (
    <Scroller>
      <Content>{children}</Content>
    </Scroller>
  )
}

/** Holds a PageHeader above one or more PageBody views. */
export const PageFrame = Frame

type PageProps = Omit<PageHeaderProps, 'children'> & { actions?: ReactNode; children: ReactNode }

/** A whole page: the header stays in place and the content scrolls. */
export function Page({ actions, children, ...header }: PageProps) {
  return (
    <PageFrame>
      <PageHeader {...header}>{actions}</PageHeader>
      <PageBody>{children}</PageBody>
    </PageFrame>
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
