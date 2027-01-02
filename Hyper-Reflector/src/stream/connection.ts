const GATHER_LIMIT_MS = 1500

/** The server takes one complete offer, so this waits for the addresses to be collected first. */
export async function createFullOffer(peer: RTCPeerConnection): Promise<string> {
    await peer.setLocalDescription(await peer.createOffer())
    if (peer.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, GATHER_LIMIT_MS)
            peer.addEventListener('icegatheringstatechange', () => {
                if (peer.iceGatheringState !== 'complete') return
                clearTimeout(timer)
                resolve()
            })
        })
    }
    return peer.localDescription?.sdp ?? ''
}
