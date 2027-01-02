import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { prefersReducedMotion, useCountTo } from '../../hooks/useCountTo'
import { useRankName } from '../../hooks/useRankName'
import { summarizeElo, type EloMatch } from '../../match/eloSummary'
import { getRank, getRankProgress } from '../../ranks'
import { Button, Modal, ProgressBar, Row, Stack, Text } from '../../ui'
import { useSettingsStore } from '../../state/store'
import { playPop, playRankUp, prepareEloSounds } from '../../utils/eloSounds'
import { RankImage } from './RankImage'

const signed = (value: number) => (value > 0 ? `+${value}` : String(value))

/** Pops for every point while the number counts, and celebrates each new rank. */
function useEloSounds(elo: number, before: number, after: number) {
  const lastRef = useRef(before)
  const isOn = useSettingsStore((s) => s.eloSound && !s.allSoundsMuted)

  useEffect(() => { void prepareEloSounds().catch(() => {}) }, [])

  useEffect(() => {
    const last = lastRef.current
    lastRef.current = elo
    if (!isOn || prefersReducedMotion()) return
    const step = Math.sign(elo - last)
    for (let value = last; value !== elo; value += step) {
      const point = value + step - before
      if (point !== 0) void playPop(point, after - before || 1)
    }
    const highest = Math.max(last, before)
    if (elo > highest && getRank(elo) !== getRank(highest)) void playRankUp()
  }, [elo])
}

export function EloPopup({ match, onClose }: { match: EloMatch; onClose: () => void }) {
  const summary = summarizeElo(match)
  return summary && <EloResult {...summary} opponentName={match.opponentName} onClose={onClose} />
}

type EloResultProps = NonNullable<ReturnType<typeof summarizeElo>> & { opponentName: string | null; onClose: () => void }

function EloResult({ before, after, wins, losses, opponentName, onClose }: EloResultProps) {
  const { t } = useTranslation()
  const rankName = useRankName()
  const elo = Math.round(useCountTo(before, after))
  useEloSounds(elo, before, after)
  const rank = getRank(elo)
  const isRankUp = rank.minElo > getRank(before).minElo
  const { next, progress } = getRankProgress(elo)
  const change = after - before
  const nextLabel = next ? t('eloPopup.toNext', { elo: next.minElo - elo, rank: rankName(next) }) : t('eloPopup.highest')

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
          {isRankUp ? t('eloPopup.rankUp', { rank: rankName(rank) }) : rankName(rank)}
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
