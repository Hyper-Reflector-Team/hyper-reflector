import { User } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../ui'

export function ProfileButton({ uid, onView }: { uid: string; onView?: (uid: string) => void }) {
  const { t } = useTranslation()
  if (!onView) return null
  return (
    <IconButton
      type="button"
      size="sm"
      variant="ghost"
      title={t('playerList.profile')}
      aria-label={t('playerList.profile')}
      onClick={() => onView(uid)}
    >
      <User size={14} />
    </IconButton>
  )
}
