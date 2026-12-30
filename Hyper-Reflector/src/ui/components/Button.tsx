import { css, type Theme } from '@emotion/react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'

type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'
  size?: 'sm' | 'md' | 'lg'
  block?: boolean
}

const variants = {
  link: (t: Theme) => css`
    height: auto;
    padding: 0;
    background: transparent;
    color: ${t.colors.accent};
    &:hover:not(:disabled) { text-decoration: underline; }
  `,
  primary: (t: Theme) => css`
    background: ${t.colors.accent};
    color: ${t.colors.onAccent};
    &:hover:not(:disabled) { background: ${t.colors.accentHover}; }
  `,
  secondary: (t: Theme) => css`
    background: ${t.colors.raised};
    color: ${t.colors.text};
    &:hover:not(:disabled) { background: ${t.colors.raisedHover}; }
  `,
  ghost: (t: Theme) => css`
    background: transparent;
    color: ${t.colors.muted};
    &:hover:not(:disabled) { background: ${t.colors.raised}; color: ${t.colors.text}; }
  `,
  danger: (t: Theme) => css`
    background: ${t.colors.bad};
    color: ${t.colors.onStatus};
    &:hover:not(:disabled) { opacity: 0.88; }
  `,
}

export const Button = styled('button', ownProps('variant', 'size', 'block'))<ButtonProps>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.space.sm};
  flex-shrink: ${({ block }) => (block ? 1 : 0)};
  width: ${({ block }) => (block ? '100%' : 'auto')};
  min-width: 0;
  height: ${({ theme, size = 'md' }) => theme.control[size]};
  padding: 0 ${({ theme, size = 'md' }) => (size === 'sm' ? theme.space.sm : theme.space.md)};
  border: 0;
  border-radius: ${({ theme, size = 'md' }) => (size === 'sm' ? theme.radius.sm : theme.radius.md)};
  font: inherit;
  font-size: ${({ theme, size = 'md' }) => (size === 'sm' ? theme.font.size.sm : theme.font.size.md)};
  /* The same for every variant, so a button keeps its width when it is selected. */
  font-weight: ${({ theme }) => theme.font.weight.medium};
  white-space: nowrap;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.text};
    outline-offset: -2px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  ${({ theme, variant = 'secondary' }) => variants[variant](theme)}
`

/** Square button for a single icon. Give it an aria-label. */
export const IconButton = styled(Button)`
  width: ${({ theme, size = 'md' }) => theme.control[size]};
  padding: 0;
`
