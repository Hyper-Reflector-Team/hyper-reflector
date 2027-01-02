import { useEffect, useState } from 'react'
import type { RankQueuePendingData } from '../../hooks/useWebSocket'
import { Button, Grid, Modal, Stack, Text } from '../../ui'
import { ConnectionType } from '../ConnectionType'
import { CountryFlag } from '../CountryFlag'
import { PlayerName } from '../PlayerName'
import { Rating } from '../Rating'
import { PingBars } from '../lobby/PingBars'
import { PingText } from '../lobby/PingText'

const secondsUntil = (time: number) => Math.max(0, Math.ceil((time - Date.now()) / 1000))

function Side({ player }: { player: RankQueuePendingData['playerA'] }) {
  return (
    <Stack align="center" gap="xs">
      <CountryFlag code={player.countryCode} className="h-5" />
      <PlayerName name={player.userName}>
        <Text bold size="lg" truncate>{player.userName}</Text>
      </PlayerName>
      <Rating elo={player.accountElo} size={32} />
      <ConnectionType quality={player.connectionQuality} />
    </Stack>
  )
}

type RankedMatchPopupProps = { data: RankQueuePendingData; onAccept: () => void; onDecline: () => void }

export function RankedMatchPopup({ data, onAccept, onDecline }: RankedMatchPopupProps) {
  const [countdown, setCountdown] = useState(() => secondsUntil(data.expiresAt))
  const ping = { ping: data.playerA.ping, source: data.playerA.pingSource }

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
      <Grid columns="1fr 84px 1fr" style={{ alignItems: 'center' }}>
        <Side player={data.playerA} />
        <Stack align="center" gap="xs">
          <Text bold tone="muted">VS</Text>
          <PingBars {...ping} />
          <PingText {...ping} size="xs" />
        </Stack>
        <Side player={data.playerB} />
      </Grid>
    </Modal>
  )
}
