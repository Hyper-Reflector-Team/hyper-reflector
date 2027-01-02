import styled from '@emotion/styled'
import type { UiTheme } from '../theme/createTheme'
import { ownProps } from '../theme/ownProps'
import { PHONE } from '../theme/screens'

export type Tone = 'text' | 'muted' | 'accent' | 'good' | 'warn' | 'serious' | 'bad' | 'chatText' | 'nameSelf' | 'nameOther'
type TextProps = {
  tone?: Tone
  size?: keyof UiTheme['font']['size']
  bold?: boolean
  mono?: boolean
  /** Keeps the text on one line and ends it with an ellipsis. */
  truncate?: boolean
}

export const Text = styled('span', ownProps('tone', 'size', 'bold', 'mono', 'truncate'))<TextProps>`
  margin: 0;
  min-width: 0;
  color: ${({ theme, tone = 'text' }) => theme.colors[tone]};
  font-size: ${({ theme, size = 'md' }) => theme.font.size[size]};
  font-weight: ${({ theme, bold }) => theme.font.weight[bold ? 'bold' : 'normal']};
  ${({ mono }) => mono && 'font-family: ui-monospace, Consolas, monospace; overflow-wrap: anywhere;'}
  ${({ truncate }) => truncate && 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;'}
`

export const Heading = styled('h2', ownProps('large'))<{ large?: boolean }>`
  margin: 0;
  font-size: ${({ theme }) => theme.font.size.lg};
  font-weight: ${({ theme }) => theme.font.weight.bold};
  line-height: 1.25;

  h1& {
    font-size: ${({ theme, large }) => theme.font.size[large ? 'xxl' : 'xl']};
    overflow-wrap: anywhere;
    ${PHONE} { font-size: ${({ theme }) => theme.font.size.xl}; }
  }
`

export const Badge = styled('span', ownProps('tone'))<{ tone?: Tone }>`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: color-mix(in srgb, currentColor 16%, transparent);
  color: ${({ theme, tone = 'muted' }) => theme.colors[tone]};
  font-size: ${({ theme }) => theme.font.size.xs};
  line-height: 1.35;
  white-space: nowrap;
`
