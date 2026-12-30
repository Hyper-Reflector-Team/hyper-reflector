import { invoke } from '@tauri-apps/api/core'
import api from '../external-api/requests'
import { DEFAULT_GAME_ROM } from '../games'
import { useSettingsStore } from '../state/store'
import { auth } from '../utils/firebase'
import { ensureDefaultEmulatorPath } from '../utils/pathSettings'

export type SavedReplay = { path: string; views: number }

async function fetchToDisk(replayId: number, purpose: 'watch' | 'download'): Promise<SavedReplay> {
    const { bytes, views } = await api.getReplayFile(auth, replayId, purpose === 'watch')
    const path = await invoke<string>('save_replay_file', {
        replayId,
        bytes: Array.from(bytes),
        toDownloads: purpose === 'download',
    })
    return { path, views }
}

export const downloadReplay = (replayId: number) => fetchToDisk(replayId, 'download')

/** Opens the replay in the emulator. The server only records the default game. */
export async function watchReplay(replayId: number): Promise<SavedReplay> {
    if (!useSettingsStore.getState().emulatorPath?.trim()) await ensureDefaultEmulatorPath()
    const saved = await fetchToDisk(replayId, 'watch')
    await invoke('watch_replay', {
        exePath: useSettingsStore.getState().emulatorPath,
        rom: DEFAULT_GAME_ROM,
        replayPath: saved.path,
    })
    return saved
}
