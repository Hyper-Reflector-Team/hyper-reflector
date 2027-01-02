import styled from '@emotion/styled'
import type { UiTheme } from '../theme/createTheme'
import { ownProps } from '../theme/ownProps'

type Space = keyof UiTheme['space']

type FlexProps = {
  gap?: Space
  pad?: Space
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  justify?: 'start' | 'center' | 'end' | 'space-between'
  wrap?: boolean
  grow?: boolean
  scroll?: boolean
}

const layout = ownProps('gap', 'pad', 'align', 'justify', 'wrap', 'grow', 'scroll', 'columns', 'minWidth')

export const Stack = styled('div', layout)<FlexProps>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme, gap = 'sm' }) => theme.space[gap]};
  padding: ${({ theme, pad = 'none' }) => theme.space[pad]};
  align-items: ${({ align = 'stretch' }) => align};
  justify-content: ${({ justify = 'start' }) => justify};
  flex: ${({ grow }) => (grow ? '1 1 0' : '0 1 auto')};
  min-width: 0;
  min-height: 0;
  ${({ scroll }) => scroll && 'overflow-y: auto; && > * { flex-shrink: 0; }'}
`

export const Row = styled('div', layout)<FlexProps>`
  display: flex;
  gap: ${({ theme, gap = 'sm' }) => theme.space[gap]};
  padding: ${({ theme, pad = 'none' }) => theme.space[pad]};
  align-items: ${({ align = 'center' }) => align};
  justify-content: ${({ justify = 'start' }) => justify};
  flex: ${({ grow }) => (grow ? '1 1 0' : '0 1 auto')};
  flex-wrap: ${({ wrap }) => (wrap ? 'wrap' : 'nowrap')};
  min-width: 0;
  min-height: 0;
`

type GridProps = {
  /** Any grid-template-columns value, such as "200px 1fr 300px". */
  columns?: string
  /** Fits as many equal columns as possible at this width. Ignored when columns is set. */
  minWidth?: string
  gap?: Space
  pad?: Space
  grow?: boolean
}

export const Grid = styled('div', layout)<GridProps>`
  display: grid;
  grid-template-columns: ${({ columns, minWidth = '220px' }) =>
    columns ?? `repeat(auto-fill, minmax(min(100%, ${minWidth}), 1fr))`};
  gap: ${({ theme, gap = 'md' }) => theme.space[gap]};
  padding: ${({ theme, pad = 'none' }) => theme.space[pad]};
  flex: ${({ grow }) => (grow ? '1 1 0' : '0 1 auto')};
  min-width: 0;
  min-height: 0;

  & > * {
    min-width: 0;
    min-height: 0;
  }
`

export const Spacer = styled.div`
  flex: 1 1 0;
`

/** A list that scrolls by itself once it is long, so that what follows stays close. */
export const ScrollArea = styled.div`
  max-height: min(420px, 50vh);
  margin: 0;
  padding: 0 ${({ theme }) => theme.space.md} ${({ theme }) => theme.space.md};
  overflow: auto;
  list-style: none;
`

export const Divider = styled.hr`
  width: 100%;
  margin: 0;
  border: 0;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`
