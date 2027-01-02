import { STREAM_FPS, type StreamQuality } from './capture'

const AUDIO_BITS_PER_SECOND = 96_000

/** H.264 first, because most graphics cards can encode it and leave the processor to the game. */
function preferH264(transceiver: RTCRtpTransceiver) {
    const codecs = RTCRtpSender.getCapabilities('video')?.codecs ?? []
    const isH264 = ({ mimeType }: { mimeType: string }) => mimeType.toLowerCase() === 'video/h264'
    transceiver.setCodecPreferences([...codecs.filter(isH264), ...codecs.filter((codec) => !isH264(codec))])
}

/** Adds the picture and sound to a connection. Call limitBitrate once the connection is negotiated. */
export function addStream(peer: RTCPeerConnection, stream: MediaStream) {
    for (const track of stream.getTracks()) {
        const transceiver = peer.addTransceiver(track, { direction: 'sendonly', streams: [stream] })
        if (track.kind === 'video') preferH264(transceiver)
    }
}

export async function limitBitrate(peer: RTCPeerConnection, { kbps }: StreamQuality) {
    for (const sender of peer.getSenders()) {
        const parameters = sender.getParameters()
        if (!sender.track || !parameters.encodings?.length) continue
        const isVideo = sender.track.kind === 'video'
        parameters.encodings[0].maxBitrate = isVideo ? kbps * 1000 : AUDIO_BITS_PER_SECOND
        if (isVideo) {
            parameters.encodings[0].maxFramerate = STREAM_FPS
            parameters.degradationPreference = 'maintain-framerate'
        }
        await sender.setParameters(parameters)
    }
}

/**
 * The sender reads these from the receiving side's answer. Without them the picture starts out shrunk
 * until the connection is trusted, and the sound is sent in mono.
 */
export function tuneAnswer(sdp = '', { kbps }: StreamQuality) {
    const opus = /a=rtpmap:(\d+) opus\//i.exec(sdp)?.[1]
    return sdp
        .replace(/^(a=fmtp:\d+ .*(?:profile-level-id|profile-id)=[^\r\n]*)/gm, `$1;x-google-start-bitrate=${kbps}`)
        .replace(new RegExp(`^(a=fmtp:${opus} [^\\r\\n]*)`, 'm'), `$1;stereo=1`)
}
