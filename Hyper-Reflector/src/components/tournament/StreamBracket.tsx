import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '@emotion/react'
import styled from '@emotion/styled'
import { useElementSize } from '../../hooks/useElementSize'
import { CARD } from '../../tournaments/bracketLayout'
import { getPlacements } from '../../tournaments/bracketEngine'
import { getStreamParts, getZoom, layoutForStream } from '../../tournaments/streamBracket'
import { getDisqualified } from '../../tournaments/tournamentRules'
import type { TournamentView } from '../../types'
import { Heading, Row, Stack, Text } from '../../ui'
import { MatchCell, type BracketInfo } from './MatchCell'
import { RoundLabel, linePath } from './bracketParts'

const NEXT_PART_MS = 20_000
const nothing = () => {}

/** There can be anything behind it, so text needs its own contrast. */
const Screen = styled(Stack)`
  height: 100vh;
  padding: 24px;
  overflow: hidden;

  h1, h3, span { text-shadow: 0 1px 3px ${({ theme }) => theme.colors.background}, 0 0 8px ${({ theme }) => theme.colors.background}; }
  [data-label] span { color: ${({ theme }) => theme.colors.text}; }
  [data-match] span { text-shadow: none; }
`

/** The bracket for a stream: nothing to click, and always as large as fits. */
export function StreamBracket({ view }: { view: TournamentView }) {
  const { t } = useTranslation()
  const theme = useTheme()
  const { tournament, matches, registrations } = view
  const { ref, size } = useElementSize<HTMLDivElement>()
  const [partKey, setPartKey] = useState<string | null>(null)

  const parts = useMemo(() => getStreamParts(tournament, matches), [tournament, matches])
  const index = Math.max(0, parts.findIndex((p) => p.key === partKey))
  const part = parts[index]
  const nextKey = parts[(index + 1) % parts.length].key
  useEffect(() => {
    if (nextKey === part.key) return
    const timer = setTimeout(() => setPartKey(nextKey), NEXT_PART_MS)
    return () => clearTimeout(timer)
  }, [part.key, nextKey])

  const layout = useMemo(() => size && layoutForStream(part.matches, size), [part, size])
  const zoom = size && layout ? getZoom(layout, size) : 1
  const placeOf = (id: string) => layout!.matches.find((p) => p.match.id === id)!

  const out = getDisqualified(registrations)
  const inBracket = new Set(matches.flatMap((m) => [m.slot1?.uid, m.slot2?.uid]))
  const info: BracketInfo = {
    tournament, matches, registrations, out,
    isOrganizer: false,
    currentUid: null,
    movable: [],
    draggedUid: null,
    seeds: new Map(registrations.map((r, i) => [r.uid, i + 1] as const).filter(([uid]) => inBracket.has(uid))),
    onEnterResult: nothing, onAssignSlot: nothing, onRevertMatch: nothing,
  }
  const champions = tournament.status === 'completed'
    ? getPlacements(matches, out).filter((p) => p.placement === 1).map((p) => registrations.find((r) => r.uid === p.uid)?.userName)
    : []
  const partName = part.poolName ? t('tournamentPage.poolNamed', { name: part.poolName })
    : matches.some((m) => m.pool != null) ? t('tournamentPage.finalsTab') : null

  return (
    <Screen gap="md" inert>
      <Row justify="space-between" style={{ flexShrink: 0 }}>
        <Row>
          <Heading as="h1">{tournament.name}</Heading>
          {partName && <Text size="lg" bold>{partName}</Text>}
        </Row>
        {champions.length > 0 && (
          <Row>
            <Text size="lg">{t(champions.length > 1 ? 'tournamentPage.sharedFirst' : 'tournamentPage.champion')}</Text>
            <Text size="lg" bold tone="accent">{champions.join(', ')}</Text>
          </Row>
        )}
      </Row>
      <div ref={ref} style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {size && layout && (
          <div
            style={{
              position: 'absolute',
              left: (size.width - layout.width * zoom) / 2,
              top: 0,
              width: layout.width,
              height: layout.height,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
            }}
          >
            <svg width={layout.width} height={layout.height} style={{ position: 'absolute', overflow: 'visible' }}>
              {layout.links.map(({ from, to }) => {
                const [start, end] = [placeOf(from.id), placeOf(to)]
                return (
                  <path
                    key={`${from.id}-${to}`}
                    d={linePath(start.x + CARD.width, start.y + CARD.height / 2, end.x, end.y + CARD.height / 2)}
                    fill="none"
                    stroke={theme.colors.muted}
                    strokeWidth={2}
                  />
                )
              })}
            </svg>
            {layout.labels.map(({ id, x, y, textKey, round }) => (
              <div key={id} data-label style={{ position: 'absolute', left: x, top: y }}>
                <RoundLabel textKey={textKey} round={round} />
              </div>
            ))}
            {layout.matches.map(({ match, x, y }) => (
              <div key={match.id} style={{ position: 'absolute', left: x, top: y, width: CARD.width, height: CARD.height }}>
                <MatchCell {...info} match={match} />
              </div>
            ))}
          </div>
        )}
      </div>
    </Screen>
  )
}
