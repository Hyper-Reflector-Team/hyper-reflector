import type { StreamQuality } from './capture'
import { addStream, limitBitrate, tuneAnswer } from './sender'

export type StreamStats = {
    width: number
    height: number
    fps: number
    kbps: number
    hasSound: boolean
    /** How long the encoder spends on each frame. */
    encodeMs: number
    /** Why the encoder is holding back, if it is. */
    limitedBy: 'none' | 'cpu' | 'bandwidth' | 'other'
}

type VideoReport = {
    frameWidth?: number
    frameHeight?: number
    framesPerSecond?: number
    framesEncoded?: number
    totalEncodeTime?: number
    qualityLimitationReason?: StreamStats['limitedBy']
}

type Totals = { at: number; bytes: number; frames: number; encodeTime: number; audioEnergy: number }

/** Sends a stream through a real connection from this app to itself, so it can be judged without a server. */
export async function startLoopback(stream: MediaStream, quality: StreamQuality) {
    const sender = new RTCPeerConnection()
    const receiver = new RTCPeerConnection()
    const received = new MediaStream()
    let last: Totals | null = null

    const stop = () => {
        sender.close()
        receiver.close()
    }

    const readStats = async (): Promise<StreamStats | null> => {
        let video: VideoReport | null = null
        let bytes = 0
        let audioEnergy = 0
        for (const report of (await sender.getStats()).values()) {
            if (report.type === 'media-source') audioEnergy += report.totalAudioEnergy ?? 0
            if (report.type !== 'outbound-rtp') continue
            bytes += report.bytesSent ?? 0
            if (report.kind === 'video') video = report
        }
        if (!video) return null

        const now = { at: performance.now(), bytes, frames: video.framesEncoded ?? 0, encodeTime: video.totalEncodeTime ?? 0, audioEnergy }
        const before = last
        last = now
        if (!before) return null
        const frames = now.frames - before.frames
        return {
            width: video.frameWidth ?? 0,
            height: video.frameHeight ?? 0,
            fps: Math.round(video.framesPerSecond ?? 0),
            kbps: Math.round(((now.bytes - before.bytes) * 8) / (now.at - before.at)),
            hasSound: now.audioEnergy > before.audioEnergy,
            encodeMs: frames > 0 ? ((now.encodeTime - before.encodeTime) * 1000) / frames : 0,
            limitedBy: video.qualityLimitationReason ?? 'none',
        }
    }

    try {
        sender.onicecandidate = ({ candidate }) => void receiver.addIceCandidate(candidate ?? undefined).catch(() => {})
        receiver.onicecandidate = ({ candidate }) => void sender.addIceCandidate(candidate ?? undefined).catch(() => {})
        receiver.ontrack = ({ track }) => received.addTrack(track)

        addStream(sender, stream)
        const offer = await sender.createOffer()
        // Both sides have to know about the offer before either starts sending candidates.
        await receiver.setRemoteDescription(offer)
        await sender.setLocalDescription(offer)
        const answer = await receiver.createAnswer()
        await sender.setRemoteDescription({ type: 'answer', sdp: tuneAnswer(answer.sdp, quality) })
        await receiver.setLocalDescription(answer)
        await limitBitrate(sender, quality)
    } catch (error) {
        stop()
        throw error
    }
    return { received, readStats, stop }
}
