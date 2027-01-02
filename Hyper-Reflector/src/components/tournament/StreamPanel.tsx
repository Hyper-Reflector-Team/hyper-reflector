import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { ExternalLink, Play, X } from 'lucide-react'
import { readStream } from '../../tournaments/streamLinks'
import { Button, Panel, Row, Tabs, Text } from '../../ui'

const LinkButton = Button.withComponent('a')

const Player = styled.iframe`
  display: block;
  width: 100%;
  max-width: 760px;
  aspect-ratio: 16 / 9;
  margin: 0 auto;
  border: 0;
  background: #000;
`

/** Nothing is loaded from Twitch or YouTube before the viewer presses play. */
export function StreamPanel({ links }: { links: string[] }) {
  const { t } = useTranslation()
  const streams = links.flatMap((link) => readStream(link, window.location) ?? [])
  const [pickedLink, setPickedLink] = useState<string | null>(null)
  const [isPlaying, setPlaying] = useState(false)

  const stream = streams.find((s) => s.link === pickedLink) ?? streams[0]
  if (!stream) return null

  const nameOf = (s: typeof stream) => {
    const sameSite = streams.filter((other) => other.site === s.site && !other.channel)
    return s.channel ?? (sameSite.length > 1 ? `${s.site} ${sameSite.indexOf(s) + 1}` : s.site)
  }

  return (
    <Panel style={{ flexShrink: 0 }}>
      <Row pad="md" wrap justify="space-between">
        <Row wrap>
          {streams.length > 1 ? (
            <Tabs
              label={t('tournamentPage.streams')}
              size="sm"
              active={stream.link}
              onChange={setPickedLink}
              items={streams.map((s) => ({ id: s.link, label: nameOf(s) }))}
            />
          ) : (
            <Text bold>{stream.channel ? t('tournamentPage.liveOn', { name: stream.channel, site: stream.site }) : stream.site}</Text>
          )}
          {!isPlaying && stream.playerUrl && (
            <Text size="sm" tone="muted">{t('tournamentPage.streamSeesIp', { site: stream.site })}</Text>
          )}
        </Row>
        <Row>
          <LinkButton href={stream.link} target="_blank" rel="noopener noreferrer" size="sm" style={{ textDecoration: 'none' }}>
            <ExternalLink size={13} /> {t('tournamentPage.openInBrowser')}
          </LinkButton>
          {stream.playerUrl && (
            <Button
              type="button"
              size="sm"
              variant={isPlaying ? 'secondary' : 'primary'}
              style={{ width: 76 }}
              onClick={() => setPlaying(!isPlaying)}
            >
              {isPlaying ? <X size={13} /> : <Play size={13} />}
              {t(isPlaying ? 'tournamentPage.hideStream' : 'tournamentPage.playStream')}
            </Button>
          )}
        </Row>
      </Row>
      {isPlaying && stream.playerUrl && (
        <Player
          key={stream.link}
          src={stream.playerUrl}
          title={nameOf(stream)}
          // The player cannot send the whole app or website to another page.
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-storage-access-by-user-activation"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          // YouTube refuses to play when it cannot see which page it is on.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </Panel>
  )
}
