import styled from '@emotion/styled'

/** Floating box for menus and suggestions. Its parent needs position: relative. */
export const Popover = styled.div`
  position: absolute;
  z-index: 20;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.panel};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
`
