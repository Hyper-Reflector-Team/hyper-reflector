import { useTranslation } from 'react-i18next'
import { useCountTo } from '../../hooks/useCountTo'
import { summarizeElo, type EloMatch } from '../../match/eloSummary'
import { getRank, getRankProgress } from '../../ranks'
import { Button, Modal, ProgressBar, Row, Stack, Text } from '../../ui'
import { RankImage } from './RankImage'

const signed = (value: number) => (value > 0 ? `+${value}` : String(value))

export function EloPopup({ match, onClose }: { match: EloMatch; onClose: () => void }) {
  const summary = summarizeElo(match)
  return summary && <EloResult {...summary} opponentName={match.opponentName} onClose={onClose} />
}

type EloResultProps = NonNullable<ReturnType<typeof summarizeElo>> & { opponentName: string | null; onClose: () => void }

function EloResult({ before, after, wins, losses, opponentName, onClose }: EloResultProps) {
  const { t } = useTranslation()
  const elo = Math.round(useCountTo(before, after))
  const rank = getRank(elo)
  const isRankUp = rank.minElo > getRank(before).minElo
  const { next, progress } = getRankProgress(elo)
  const change = after - before
  const nextLabel = next ? t('eloPopup.toNext', { elo: next.minElo - elo, rank: t(`ranks.${next.id}`) }) : t('eloPopup.highest')

  return (
    <Modal
      title={t('eloPopup.title')}
      width={360}
      onClose={onClose}
      closeLabel={t('eloPopup.continue')}
      footer={<Button type="button" variant="primary" block data-autofocus onClick={onClose}>{t('eloPopup.continue')}</Button>}
    >
      <Stack align="center" gap="xs">
        {opponentName && <Text truncate style={{ maxWidth: '100%' }}>{t('eloPopup.versus', { name: opponentName })}</Text>}
        <Text size="sm" tone="muted">{t('eloPopup.score', { wins, losses })}</Text>
        <RankImage rank={rank} />
        <Text bold size="lg" tone={isRankUp ? 'accent' : 'text'}>
          {isRankUp ? t('eloPopup.rankUp', { rank: t(`ranks.${rank.id}`) }) : t(`ranks.${rank.id}`)}
        </Text>
        <Row align="baseline">
          <Text bold size="xl" style={{ fontVariantNumeric: 'tabular-nums' }}>{elo}</Text>
          <Text bold size="lg" tone={change > 0 ? 'good' : change < 0 ? 'bad' : 'muted'}>{signed(change)}</Text>
        </Row>
        <ProgressBar value={progress} label={nextLabel} />
        <Text size="xs" tone="muted">{nextLabel}</Text>
      </Stack>
    </Modal>
  )
}
