import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'

/** Full-width row you can click, such as a lobby or a search result. */
export const ListButton = styled('button', ownProps('selected'))<{ selected?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.space.sm};
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: ${({ theme }) => theme.control.md};
  padding: 0 ${({ theme }) => theme.space.sm};
  border: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme, selected }) => (selected ? theme.colors.raised : 'transparent')};
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: ${({ theme }) => theme.colors.raisedHover}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.accent}; outline-offset: -2px; }
`
