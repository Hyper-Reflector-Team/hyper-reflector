import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Spacer, Tabs, Text } from '../../ui'
import { MENU_ITEM_WIDTH, MenuButton } from './MenuButton'

export type Page = 'lobby' | 'code' | 'pools' | 'players' | 'lab' | 'settings'

const ITEMS: { id: Page; labelKey: string }[] = [
  { id: 'lobby', labelKey: 'nav.lobby' },
  { id: 'code', labelKey: 'codeMatch.title' },
  { id: 'pools', labelKey: 'nav.pools' },
  { id: 'players', labelKey: 'nav.players' },
  { id: 'lab', labelKey: 'nav.lab' },
  { id: 'settings', labelKey: 'nav.settings' },
]

const Bar = styled.header`
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  flex-shrink: 0;
  padding: ${({ theme }) => theme.space.xs};
  background: ${({ theme }) => theme.colors.panel};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};

  .detail { white-space: nowrap; }
  @media (max-width: 1180px) { .detail { display: none; } }
`

type MainMenuProps = {
  currentPage: Page
  onNavigate: (page: Page) => void
  /** Limits which pages are listed. Leave out to list them all. */
  pages?: Page[]
  onSignIn?: () => void
  /** Right side of the bar. */
  children?: ReactNode
}

export function MainMenu({ currentPage, onNavigate, pages, onSignIn, children }: MainMenuProps) {
  const { t } = useTranslation()
  const items = ITEMS.filter(({ id }) => !pages || pages.includes(id))
  return (
    <Bar>
      <Tabs
        label={t('nav.menu')}
        active={currentPage}
        onChange={onNavigate}
        itemWidth={`minmax(max-content, ${MENU_ITEM_WIDTH})`}
        items={items.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))}
      />
      <Spacer />
      <Text className="detail" size="xs" tone="muted">{__APP_VERSION__}</Text>
      {children}
      {onSignIn && <MenuButton type="button" onClick={onSignIn}>{t('nav.signIn')}</MenuButton>}
    </Bar>
  )
}
