import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trophy } from 'lucide-react'
import { getPlacementRows } from '../../tournaments/placements'
import type { TournamentMatch } from '../../types'
import { Button, Modal, Row, Stack, Tabs, Text } from '../../ui'
import { PlayerLink } from './ProfileLinks'

const SIZES = [3, 8, 16, 32]
const USUAL_SIZE = 8

/** "Top 8", which opens the list of who placed where. */
export function PlacementsButton({ matches, size }: { matches: TournamentMatch[]; size?: 'sm' | 'md' }) {
  const { t } = useTranslation()
  const rows = useMemo(() => getPlacementRows(matches), [matches])
  const sizes = SIZES.filter((size) => size < rows.length)
  const usual = sizes.filter((size) => size <= USUAL_SIZE).pop()
  const [picked, setPicked] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const shown = picked ?? String(usual ?? 'all')
  const nameOf = (size: string) => (size === 'all' ? t('tournamentPage.allPlaces') : t('tournamentPage.top', { count: Number(size) }))

  return (
    <>
      <Button type="button" size={size} onClick={() => {
        setPicked(null)
        setOpen(true)
      }}>
        <Trophy size={13} /> {usual ? nameOf(String(usual)) : t('tournamentPage.placements')}
      </Button>
      {open && (
        <Modal
          title={t('tournamentPage.placements')}
          width={420}
          closeLabel={t('tournamentPage.close')}
          closeOnBackdrop
          onClose={() => setOpen(false)}
        >
          <Stack gap="md">
            {sizes.length > 0 && (
              <Tabs
                label={t('tournamentPage.placements')}
                size="sm"
                active={shown}
                onChange={setPicked}
                items={[...sizes.map(String), 'all'].map((id) => ({ id, label: nameOf(id) }))}
              />
            )}
            <Stack as="ol" gap="none">
              {(shown === 'all' ? rows : rows.slice(0, Number(shown))).map(({ place, player }, i) => (
                <li key={player?.uid ?? `open-${i}`}>
                  <Row style={{ minHeight: 32 }}>
                    <Text bold={place <= 3} tone="muted" style={{ width: '3ch', flexShrink: 0, textAlign: 'right' }}>{place}</Text>
                    {player
                      ? <PlayerLink uid={player.uid} name={player.userName} bold={place <= 3} tone={place === 1 ? 'accent' : 'text'} />
                      : <Text tone="muted">{t('tournamentPage.placeOpen')}</Text>}
                  </Row>
                </li>
              ))}
            </Stack>
          </Stack>
        </Modal>
      )}
    </>
  )
}
