import { Shield } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ModerationTools } from '../../moderation/types'
import type { V2User } from '../../types'
import { IconButton } from '../../ui'

type ModerateButtonProps = { user: V2User; currentUserUid?: string; moderation?: ModerationTools }

/** Only there when the viewer may mute or ban this player. */
export function ModerateButton({ user, currentUserUid, moderation }: ModerateButtonProps) {
  const { t } = useTranslation()
  if (!moderation || user.uid === currentUserUid || (moderation.role !== 'owner' && user.isModerator)) return null
  return (
    <IconButton
      type="button"
      size="sm"
      variant="ghost"
      title={t('moderation.open')}
      aria-label={t('moderation.openFor', { name: user.userName })}
      onClick={() => moderation.onModerate({ uid: user.uid, name: user.userName })}
    >
      <Shield size={14} />
    </IconButton>
  )
}
