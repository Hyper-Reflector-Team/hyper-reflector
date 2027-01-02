import { useTranslation } from 'react-i18next'
import { canCheckIn, type TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentView } from '../../types'
import { Button, Panel, Row, Text } from '../../ui'

type RegistrationPanelProps = {
  view: TournamentView
  currentUid: string | null
  currentName?: string
  onAct: (action: TournamentAction) => void
  /** Set when a signed-out visitor can sign in from here. */
  onNeedSignIn?: () => void
}

/** Where a player signs up, says they are there, or leaves. */
export function RegistrationPanel({ view, currentUid, currentName, onAct, onNeedSignIn }: RegistrationPanelProps) {
  const { t } = useTranslation()
  const { tournament, registrations } = view
  const isOpen = tournament.status === 'registration_open'
  const own = registrations.find((r) => !!currentUid && r.uid === currentUid)
  const showCheckIn = !!own && canCheckIn(tournament)
  if (!showCheckIn && !(isOpen && (currentUid || onNeedSignIn))) return null

  return (
    <Panel>
      <Row pad="lg" justify="space-between" wrap>
        <Text tone={showCheckIn && !own.isCheckedIn ? 'text' : 'muted'}>
          {t(
            !own ? 'tournamentPage.statusRegistrationOpen'
            : !showCheckIn ? 'tournamentPage.youAreRegistered'
            : own.isCheckedIn ? 'tournamentPage.youAreCheckedIn' : 'tournamentPage.pleaseCheckIn',
          )}
        </Text>
        <Row>
          {own && isOpen && (
            <Button type="button" onClick={() => onAct({ type: 'withdraw', uid: own.uid })}>{t('tournamentPage.withdraw')}</Button>
          )}
          {showCheckIn && (
            <Button
              type="button"
              variant={own.isCheckedIn ? 'secondary' : 'primary'}
              onClick={() => onAct({ type: 'checkIn', uid: own.uid, isCheckedIn: !own.isCheckedIn })}
            >
              {t(own.isCheckedIn ? 'tournamentPage.undoCheckIn' : 'tournamentPage.checkIn')}
            </Button>
          )}
          {!own && (
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (!currentUid) return onNeedSignIn?.()
                onAct({ type: 'register', player: { uid: currentUid, userName: currentName || t('playerProfilePage.you') } })
              }}
            >
              {t(currentUid ? 'tournamentPage.register' : 'tournamentPage.signInToRegister')}
            </Button>
          )}
        </Row>
      </Row>
    </Panel>
  )
}
