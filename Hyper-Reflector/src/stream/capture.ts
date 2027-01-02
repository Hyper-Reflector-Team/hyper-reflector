import { invoke } from '@tauri-apps/api/core'

export type StreamQuality = { height: number; kbps: number }

export const STREAM_FPS = 60

const HEADER_BYTES = 16
const SAMPLE_RATE = 48_000
const CHANNELS = 2
const BYTES_PER_SAMPLE = 2

// Chromium only, and not in TypeScript's types.
type TrackGenerator = MediaStreamTrack & { writable: WritableStream }
declare const MediaStreamTrackGenerator: new (options: { kind: 'video' | 'audio' }) => TrackGenerator

/** Windows can't capture an emulator that has taken over the whole display. Borderless full screen is fine. */
export type NoPicture = 'closed' | 'full-screen'

type CaptureEvents = {
    onOpen: (stream: MediaStream) => void
    /** The picture stopped, or never started. */
    onNoPicture: (reason: NoPicture) => void
    onError: (error: unknown) => void
}

function readFrame(bytes: ArrayBuffer): VideoFrame | NoPicture {
    const header = new DataView(bytes)
    const width = header.getUint32(0, true)
    const height = header.getUint32(4, true)
    if (width === 0) return height === 1 ? 'full-screen' : 'closed'
    return new VideoFrame(new Uint8Array(bytes, HEADER_BYTES), {
        format: 'NV12',
        codedWidth: width,
        codedHeight: height,
        timestamp: Number(header.getBigUint64(8, true)),
        colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false },
    })
}

/**
 * Waits for the emulator and captures it each time it opens, without the title bar, the cursor or
 * other programs' sound. Returns a function that stops.
 */
export function captureEmulator({ height }: StreamQuality, { onOpen, onNoPicture, onError }: CaptureEvents) {
    let stopped = false
    let current: { stream: MediaStream; video: WritableStreamDefaultWriter; audio: WritableStreamDefaultWriter } | null = null

    const open = () => {
        const video = new MediaStreamTrackGenerator({ kind: 'video' })
        const audio = new MediaStreamTrackGenerator({ kind: 'audio' })
        // Tells the encoder to give up sharpness before smoothness.
        video.contentHint = 'motion'
        audio.contentHint = 'music'
        current = { stream: new MediaStream([video, audio]), video: video.writable.getWriter(), audio: audio.writable.getWriter() }
        onOpen(current.stream)
        return current
    }

    const close = (reason: NoPicture) => {
        current?.stream.getTracks().forEach((track) => track.stop())
        current = null
        onNoPicture(reason)
    }

    /** Closing the stream fails whatever was still being written to it. */
    const ignoreIfClosed = (target: unknown) => (error: unknown) => {
        if (target === current) throw error
    }

    const pumpVideo = async () => {
        while (!stopped) {
            const frame = readFrame(await invoke<ArrayBuffer>('next_capture_frame'))
            if (typeof frame === 'string') {
                if (!stopped) close(frame)
            } else if (stopped) frame.close()
            else {
                const target = current ?? open()
                await target.video.write(frame).catch(ignoreIfClosed(target))
            }
        }
    }

    const pumpAudio = async () => {
        let written = 0
        while (!stopped) {
            const samples = await invoke<ArrayBuffer>('next_capture_audio')
            const target = current
            if (stopped || !target) continue
            const frames = samples.byteLength / (CHANNELS * BYTES_PER_SAMPLE)
            await target.audio.write(
                new AudioData({
                    format: 's16',
                    sampleRate: SAMPLE_RATE,
                    numberOfChannels: CHANNELS,
                    numberOfFrames: frames,
                    timestamp: (written * 1_000_000) / SAMPLE_RATE,
                    data: samples,
                })
            ).catch(ignoreIfClosed(target))
            written += frames
        }
    }

    const stop = () => {
        if (stopped) return
        stopped = true
        void invoke('stop_capture').catch(() => {})
        close('closed')
    }

    invoke('start_capture', { maxHeight: height })
        .then(() => Promise.all([pumpVideo(), pumpAudio()]))
        .catch((error) => {
            // Stopping ends whatever the pumps were waiting for with an error too.
            if (stopped) return
            stop()
            onError(error)
        })

    return stop
}
