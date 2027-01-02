import { createFullOffer } from './connection'

/** How far behind to play, so late or resent packets still arrive in time. */
const BUFFER_MS = 1000

type ViewerEvents = {
    onOffer: (sdp: string) => void
    onStream: (stream: MediaStream) => void
    onFailed: () => void
}

export type Viewer = { accept: (answer: string) => Promise<void>; stop: () => void }

export function receiveStream({ onOffer, onStream, onFailed }: ViewerEvents): Viewer {
    const peer = new RTCPeerConnection()
    const stream = new MediaStream()
    let stopped = false

    const stop = () => {
        stopped = true
        peer.close()
    }
    const fail = (error: unknown) => {
        if (stopped) return
        console.error('[stream] Could not watch the match:', error)
        stop()
        onFailed()
    }

    for (const kind of ['video', 'audio']) {
        const { receiver } = peer.addTransceiver(kind, { direction: 'recvonly' })
        receiver.jitterBufferTarget = BUFFER_MS
    }
    peer.ontrack = ({ track }) => stream.addTrack(track)
    peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'connected') onStream(stream)
        if (peer.connectionState === 'failed') fail('connection failed')
    }
    createFullOffer(peer).then((sdp) => {
        if (!stopped) onOffer(sdp)
    }).catch(fail)

    return { accept: (sdp) => peer.setRemoteDescription({ type: 'answer', sdp }).catch(fail), stop }
}
