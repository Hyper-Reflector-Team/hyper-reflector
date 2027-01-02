import { useTranslation } from 'react-i18next'
import { AppWindow } from 'lucide-react'
import { IconButton } from '../../ui'

export function PopOutButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  const label = t('tournamentPage.popOut')
  return (
    <IconButton type="button" size="sm" variant="ghost" title={label} aria-label={label} onClick={onClick}>
      <AppWindow size={14} />
    </IconButton>
  )
}
