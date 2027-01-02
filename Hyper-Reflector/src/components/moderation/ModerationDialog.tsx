import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getModeratedPlayer, liftPunishment, punishPlayer } from '../../external-api/moderation'
import { errorText } from '../../moderation/text'
import type { ModeratedPlayer, PunishmentKind } from '../../moderation/types'
import { Divider, ErrorText, Modal, Spinner, Stack, Text } from '../../ui'
import { PunishmentEditor } from './PunishmentEditor'

type ModerationDialogProps = { uid: string; name: string; onClose: (hasChanged: boolean) => void }

export function ModerationDialog({ uid, name, onClose }: ModerationDialogProps) {
  const { t } = useTranslation()
  const [player, setPlayer] = useState<ModeratedPlayer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const hasChanged = useRef(false)

  const load = useCallback(async () => setPlayer(await getModeratedPlayer(uid)), [uid])

  useEffect(() => {
    load().catch((err) => {
      console.error('[moderation] Could not load the player:', err)
      setError(errorText(t, err))
    })
  }, [load, t])

  const change = async (work: Promise<unknown>) => {
    await work
    hasChanged.current = true
    await load()
  }

  const editor = (kind: PunishmentKind) => (
    <PunishmentEditor
      kind={kind}
      current={player?.[kind] ?? null}
      onPunish={(minutes, reason) => change(punishPlayer(kind, uid, minutes, reason))}
      onLift={() => change(liftPunishment(kind, uid))}
    />
  )

  return (
    <Modal
      title={t('moderation.dialogTitle', { name })}
      width={520}
      closeLabel={t('moderation.close')}
      closeOnBackdrop
      onClose={() => onClose(hasChanged.current)}
    >
      {!player && !error && <Spinner />}
      <ErrorText>{error}</ErrorText>
      {player && !player.canModerate && <Text as="p" tone="muted">{t('moderation.errors.not-allowed')}</Text>}
      {player?.canModerate && (
        <Stack gap="lg">
          {editor('mute')}
          <Divider />
          {editor('ban')}
        </Stack>
      )}
    </Modal>
  )
}
