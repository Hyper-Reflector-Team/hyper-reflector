import { useEffect, useState } from 'react'
import type { RankQueuePendingData } from '../../hooks/useWebSocket'
import { Button, Grid, Modal, Row, Stack, Text } from '../../ui'
import { AdapterIcon, UnstableMark } from '../ConnectionMarks'
import { CountryFlag } from '../CountryFlag'

const secondsUntil = (time: number) => Math.max(0, Math.ceil((time - Date.now()) / 1000))

function pingText(ping: number | null) {
  if (ping === null) return null
  return ping === 0 ? '< 1 ms' : `${Math.round(ping)} ms`
}

function Side({ player }: { player: RankQueuePendingData['playerA'] }) {
  return (
    <Stack align="center" gap="xs">
      <CountryFlag code={player.countryCode} className="h-5" />
      <Text bold size="lg" truncate title={player.userName} style={{ maxWidth: '100%' }}>{player.userName}</Text>
      <Text size="sm" tone="muted">{player.accountElo} ELO</Text>
      <Row style={{ minHeight: 18 }}>
        <AdapterIcon quality={player.connectionQuality} />
        <UnstableMark quality={player.connectionQuality} />
      </Row>
    </Stack>
  )
}

type RankedMatchPopupProps = { data: RankQueuePendingData; onAccept: () => void; onDecline: () => void }

export function RankedMatchPopup({ data, onAccept, onDecline }: RankedMatchPopupProps) {
  const [countdown, setCountdown] = useState(() => secondsUntil(data.expiresAt))
  const ping = pingText(data.playerA.ping)

  useEffect(() => {
    const id = setInterval(() => setCountdown(secondsUntil(data.expiresAt)), 500)
    return () => clearInterval(id)
  }, [data.expiresAt])

  return (
    <Modal
      title="Match Found!"
      width={460}
      accessory={<Text tone={countdown <= 10 ? 'bad' : 'muted'}>{countdown}s</Text>}
      footer={
        <>
          <Button variant="primary" block onClick={onAccept}>Accept</Button>
          <Button block onClick={onDecline}>Decline</Button>
        </>
      }
    >
      <Grid columns="1fr 60px 1fr" style={{ alignItems: 'center' }}>
        <Side player={data.playerA} />
        <Stack align="center" gap="none">
          <Text bold tone="muted">VS</Text>
          {ping && <Text size="xs" tone="muted">{ping}</Text>}
        </Stack>
        <Side player={data.playerB} />
      </Grid>
    </Modal>
  )
}
