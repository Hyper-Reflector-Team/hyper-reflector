import { captureEmulator, type StreamQuality } from './capture'
import { createFullOffer } from './connection'
import { addStream, limitBitrate, tuneAnswer } from './sender'

type PublisherEvents = {
    onOffer: (sdp: string) => void
    /** It stopped by itself. A picture that went away can come back, a failure needs the player. */
    onLost: (reason: 'no-picture' | 'failed') => void
}

export type Publisher = { accept: (answer: string) => Promise<void>; stop: () => void }

/** Captures the emulator and sends it to the streaming server. */
export function publishEmulator(quality: StreamQuality, { onOffer, onLost }: PublisherEvents): Publisher {
    const peer = new RTCPeerConnection()
    let stopped = false

    const stop = () => {
        if (stopped) return
        stopped = true
        stopCapture()
        peer.close()
    }
    const lose = (reason: 'no-picture' | 'failed') => {
        if (stopped) return
        stop()
        onLost(reason)
    }
    const fail = (error: unknown) => {
        if (stopped) return
        console.error('[stream] Could not send the match:', error)
        lose('failed')
    }

    const stopCapture = captureEmulator(quality, {
        onOpen: (stream) => {
            addStream(peer, stream)
            createFullOffer(peer).then((sdp) => {
                if (!stopped) onOffer(sdp)
            }).catch(fail)
        },
        onNoPicture: () => lose('no-picture'),
        onError: fail,
    })
    peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'failed') fail('connection failed')
    }

    return {
        accept: async (answer) => {
            try {
                await peer.setRemoteDescription({ type: 'answer', sdp: tuneAnswer(answer, quality) })
                await limitBitrate(peer, quality)
            } catch (error) {
                fail(error)
            }
        },
        stop,
    }
}
