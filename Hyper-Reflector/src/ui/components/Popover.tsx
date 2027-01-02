import styled from '@emotion/styled'

/** Floating box for menus and suggestions. Its parent needs position: relative. */
export const Popover = styled.div`
  position: absolute;
  z-index: 20;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.panel};
  border: 1px solid ${({ theme }) => theme.colors.muted};
  border-radius: ${({ theme }) => theme.radius.md};
`
