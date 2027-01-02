import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_CO_ORGANIZERS, isOwner, type TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { Tournament } from '../../types'
import { Button, ErrorText, Modal, Row, Stack, Text } from '../../ui'
import { ConfirmButton } from './ConfirmButton'
import { PlayerSearchBox } from './PlayerSearchBox'

type CoOrganizersButtonProps = {
  tournament: Tournament
  currentUid: string | null
  problem: string | null
  onSearch: TournamentSource['searchPlayers']
  onAct: (action: TournamentAction) => boolean
}

/** Opens the list of people who help run the tournament. Only the organizer can add to it. */
export function CoOrganizersButton({ tournament, currentUid, problem, onSearch, onAct }: CoOrganizersButtonProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // An older problem is not about anything done here.
  const [hasActed, setHasActed] = useState(false)
  const owner = isOwner(tournament, currentUid)
  const helpers = tournament.coOrganizers ?? []
  const act = (action: TournamentAction) => {
    setHasActed(true)
    return onAct(action)
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setHasActed(false)
          setOpen(true)
        }}
      >
        {t('tournamentPage.coOrganizers')}
      </Button>
      {open && (
        <Modal
          title={t('tournamentPage.coOrganizers')}
          width={460}
          closeLabel={t('tournamentPage.close')}
          closeOnBackdrop
          onClose={() => setOpen(false)}
        >
          <Stack gap="md">
            <Text as="p" size="sm" tone="muted">{t('tournamentPage.coOrganizersHint')}</Text>
            {owner && helpers.length < MAX_CO_ORGANIZERS && (
              <PlayerSearchBox
                onSearch={onSearch}
                takenUids={[tournament.organizerUid, ...helpers.map((h) => h.uid)]}
                submitLabel={t('tournamentPage.add')}
                onPick={({ uid, userName }) => act({ type: 'addCoOrganizer', player: { uid, userName } })}
              />
            )}
            {owner && helpers.length >= MAX_CO_ORGANIZERS && (
              <Text as="p" size="sm" tone="muted">{t('tournamentPage.coOrganizersFull', { max: MAX_CO_ORGANIZERS })}</Text>
            )}
            {hasActed && problem && <ErrorText>{problem}</ErrorText>}
            <Stack as="ul" gap="xs">
              {helpers.map(({ uid, userName }) => (
                <Row as="li" key={uid} justify="space-between" style={{ minHeight: 34 }} data-helper={userName}>
                  <Text truncate>{userName}</Text>
                  {(owner || uid === currentUid) && (
                    <ConfirmButton
                      size="sm"
                      label={t(owner ? 'tournamentPage.remove' : 'tournamentPage.leave')}
                      confirmLabel={t('tournamentPage.clickAgain')}
                      title={owner ? t('tournamentPage.removePlayer', { name: userName }) : undefined}
                      onConfirm={() => act({ type: 'removeCoOrganizer', uid })}
                    />
                  )}
                </Row>
              ))}
              {helpers.length === 0 && <li><Text size="sm" tone="muted">{t('tournamentPage.noCoOrganizers')}</Text></li>}
            </Stack>
          </Stack>
        </Modal>
      )}
    </>
  )
}
