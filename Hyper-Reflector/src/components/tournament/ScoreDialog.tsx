import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_GAMES, checkScore } from '../../tournaments/bracketEngine'
import type { MatchScore, TournamentMatch } from '../../types'
import { Button, Modal, NumberStepper, Row, Stack, Text } from '../../ui'
import { ConfirmButton } from './ConfirmButton'

type ScoreDialogProps = {
  match: TournamentMatch
  bestOf: number
  /** The player who starts out ahead. */
  winnerUid: string
  onSave: (winnerUid: string, score: MatchScore | null) => void
  onDisqualify: (uid: string) => void
  onClose: () => void
}

export function ScoreDialog({ match, bestOf, winnerUid, onSave, onDisqualify, onClose }: ScoreDialogProps) {
  const { t } = useTranslation()
  const formId = useId()
  const needed = Math.ceil(bestOf / 2)
  const [score, setScore] = useState<MatchScore>(match.slot1?.uid === winnerUid ? [needed, 0] : [0, needed])

  const slots = [match.slot1, match.slot2]
  const leader = score[0] === score[1] ? null : slots[score[0] > score[1] ? 0 : 1]
  const isValid = (() => {
    try {
      return !!leader?.uid && !!checkScore(match, leader.uid, score, bestOf)
    } catch {
      return false
    }
  })()

  const note = isValid
    ? t('tournamentPage.playerWins', { name: leader!.userName })
    : bestOf > 1
      ? t('tournamentPage.winsNeeded', { count: needed, bestOf })
      : t('tournamentPage.winnerNeedsMore')

  return (
    <Modal
      title={t('tournamentPage.enterResult')}
      width={430}
      closeLabel={t('tournamentPage.cancel')}
      onClose={onClose}
      footer={
        <Row grow>
          <Button
            type="button"
            block
            disabled={!leader}
            title={t('tournamentPage.noScoreHint')}
            onClick={() => onSave(leader!.uid!, null)}
          >
            {t('tournamentPage.noScore')}
          </Button>
          <Button type="submit" form={formId} variant="primary" block disabled={!isValid}>
            {t('tournamentPage.save')}
          </Button>
        </Row>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault()
          if (isValid) onSave(leader!.uid!, score)
        }}
      >
        <Stack gap="md">
          {slots.map((slot, i) => {
            const name = slot?.userName ?? ''
            return (
              <Row key={i} justify="space-between">
                <Text truncate bold tone={leader === slot ? 'accent' : 'text'} style={{ flex: 1, minWidth: 0 }}>{name}</Text>
                <NumberStepper
                  value={score[i]}
                  max={bestOf > 1 ? needed : MAX_GAMES}
                  label={t('tournamentPage.winsOf', { name })}
                  lessLabel={t('tournamentPage.oneLessWin', { name })}
                  moreLabel={t('tournamentPage.oneMoreWin', { name })}
                  autoFocus={slot?.uid === winnerUid}
                  onChange={(games) => setScore(i === 0 ? [games, score[1]] : [score[0], games])}
                />
                <ConfirmButton
                  label={t('tournamentPage.dq')}
                  confirmLabel={t('tournamentPage.sure')}
                  title={t('tournamentPage.disqualifyPlayer', { name })}
                  onConfirm={() => onDisqualify(slot!.uid!)}
                />
              </Row>
            )
          })}
          <Text as="p" size="sm" tone="muted" truncate aria-live="polite">{note}</Text>
        </Stack>
      </form>
    </Modal>
  )
}
