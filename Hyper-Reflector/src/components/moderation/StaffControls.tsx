import { useState } from 'react'
import { Shield } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { setModerator, setPriority } from '../../external-api/moderation'
import { Button, Stack } from '../../ui'
import type { ProfileData } from '../profile/types'
import { ModerationDialog } from './ModerationDialog'
import { RightSwitch } from './RightSwitch'

type StaffControlsProps = { uid: string; profile: ProfileData; onChanged: () => void }

/** The part of a profile only owners and moderators see. The server leaves out whatever this viewer can't use. */
export function StaffControls({ uid, profile, onChanged }: StaffControlsProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const { isOwner = false, isPriority, isModerator = false, moderation } = profile
  if (!moderation?.canModerate && isPriority === undefined) return null

  return (
    <Stack gap="md" align="start">
      {moderation?.canModerate && (
        <Button type="button" onClick={() => setIsOpen(true)}>
          <Shield size={14} /> {t('moderation.open')}
        </Button>
      )}
      {isPriority !== undefined && (
        <>
          <RightSwitch
            label={t('moderation.moderator')}
            hint={t(isOwner ? 'moderation.ownerLocked' : 'moderation.moderatorHint')}
            initial={isModerator}
            locked={isOwner}
            onSave={(on) => setModerator(uid, on)}
          />
          <RightSwitch
            label={t('moderation.priority')}
            hint={t(isOwner ? 'moderation.ownerLocked' : 'moderation.priorityHint')}
            initial={isPriority}
            locked={isOwner}
            onSave={(on) => setPriority(uid, on)}
          />
        </>
      )}
      {isOpen && (
        <ModerationDialog
          uid={uid}
          name={profile.userName ?? uid}
          onClose={(hasChanged) => {
            setIsOpen(false)
            if (hasChanged) onChanged()
          }}
        />
      )}
    </Stack>
  )
}
