import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'
import { PHONE } from '../theme/screens'

/** `clear` lets a little of the page background through. */
export const Panel = styled('section', ownProps('clear'))<{ clear?: boolean }>`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: ${({ theme, clear }) => (clear ? `color-mix(in srgb, ${theme.colors.panel} 85%, transparent)` : theme.colors.panel)};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`

export const PanelHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 42px;
  padding: 0 ${({ theme }) => theme.space.lg};
  background: ${({ theme }) => theme.colors.panel};
  font-weight: ${({ theme }) => theme.font.weight.bold};

  ${PHONE} {
    flex-wrap: wrap;
    padding-block: ${({ theme }) => theme.space.sm};
  }
`

export const PanelBody = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: ${({ theme }) => theme.space.lg};
`

export const PanelFooter = styled.footer`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.lg};
  background: ${({ theme }) => theme.colors.panel};
`
