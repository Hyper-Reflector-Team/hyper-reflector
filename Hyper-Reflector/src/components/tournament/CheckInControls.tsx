import { useTranslation } from 'react-i18next'
import { isPresent, type TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentView } from '../../types'
import { Button, Row, Text } from '../../ui'
import { ConfirmButton } from './ConfirmButton'

/** How the organizer finds out who is there before starting. */
export function CheckInControls({ view, onAct }: { view: TournamentView; onAct: (action: TournamentAction) => void }) {
  const { t } = useTranslation()
  const { tournament, registrations } = view
  const open = !!tournament.isCheckInOpen
  const present = registrations.filter(isPresent).length
  const absent = registrations.length - present

  return (
    <Row wrap justify="space-between" role="group" aria-label={t('tournamentPage.checkIn')}>
      <Text size="sm" tone={open ? 'text' : 'muted'} role="status">
        {open ? t('tournamentPage.checkedInCount', { present, total: registrations.length }) : t('tournamentPage.checkInHint')}
      </Text>
      <Row wrap justify="end">
        {open && absent > 0 && present > 0 && (
          <ConfirmButton
            size="sm"
            label={t('tournamentPage.removeAbsent', { count: absent })}
            confirmLabel={t('tournamentPage.clickAgain')}
            onConfirm={() => onAct({ type: 'removeAbsent' })}
          />
        )}
        <Button type="button" size="sm" onClick={() => onAct({ type: 'setCheckIn', open: !open })}>
          {t(open ? 'tournamentPage.closeCheckIn' : 'tournamentPage.openCheckIn')}
        </Button>
      </Row>
    </Row>
  )
}
