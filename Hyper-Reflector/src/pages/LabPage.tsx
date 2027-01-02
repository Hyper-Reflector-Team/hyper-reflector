import { useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { CheckCircle2, Palette, Play, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSettingsStore } from '../state/store'
import {
  ensureDefaultEmulatorPath,
  ensureDefaultTrainingPath,
} from '../utils/pathSettings'
import { GameSelect } from '../components/GameSelect'
import { PathPicker } from '../components/PathPicker'
import { PingCheckPanel } from '../components/lobby/PingCheckPanel'
import { StreamTestPanel } from '../components/stream/StreamTestPanel'
import { ReplayAppliancePanel } from '../components/replay/ReplayAppliancePanel'
import type { V2User } from '../types'
import type { PingRecord } from '../pings/pingRecords'
import { Button, Checkbox, ErrorText, Field, Heading, Input, Page, Row, Section, Stack, Text } from '../ui'

const SFIII_ROM = 'sfiii3nr1'

// Palette extractor has some negative visual side effects — hidden until fixed.
// Flip to true to bring it back for local testing.
const SHOW_PALETTE_EXTRACTOR = false

/** Leave out pings and users when nobody is signed in. */
type LabPageProps = { pings?: PingRecord[]; users?: V2User[] }

export function LabPage({ pings, users }: LabPageProps) {
  const { t } = useTranslation()
  const emulatorPath = useSettingsStore(s => s.emulatorPath)
  const setEmulatorPath = useSettingsStore(s => s.setEmulatorPath)

  // Legacy sfiii3nr1 auto-resolved path (still used as the default fallback)
  const trainingPath = useSettingsStore(s => s.trainingPath)

  // Per-game custom Lua paths
  const luaScripts = useSettingsStore(s => s.luaScripts)
  const luaScriptSources = useSettingsStore(s => s.luaScriptSources)
  const setLuaScriptForGame = useSettingsStore(s => s.setLuaScriptForGame)

  // Selected game — persisted across sessions
  const labSelectedGame = useSettingsStore(s => s.labSelectedGame)
  const setLabSelectedGame = useSettingsStore(s => s.setLabSelectedGame)

  const labMusicMuted = useSettingsStore(s => s.labMusicMuted)

  const [launching, setLaunching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [launched, setLaunched] = useState(false)

  // Palette extractor state
  const [palPngPath, setPalPngPath] = useState<string>('')
  const [palColorIndex, setPalColorIndex] = useState<number>(0)
  const [palReplicate, setPalReplicate] = useState<boolean>(true)
  const [palExtracting, setPalExtracting] = useState(false)
  const [palResult, setPalResult] = useState<{
    out_path: string
    previews: [number, [number, number, number]][]
    total_palette_entries: number
  } | null>(null)
  const [palError, setPalError] = useState<string | null>(null)

  const isSfiii = labSelectedGame === SFIII_ROM
  const customLuaPath = luaScripts[labSelectedGame] ?? ''
  const luaSource = luaScriptSources[labSelectedGame] ?? 'auto'
  // Displayed path: custom if set; for sfiii fall back to auto-resolved default
  const displayedLuaPath = luaSource === 'custom' && customLuaPath
    ? customLuaPath
    : isSfiii
    ? trainingPath
    : ''
  const hasCustomLua = luaSource === 'custom' && !!customLuaPath

  const handleLaunch = async () => {
    setLaunching(true)
    setError(null)
    setLaunched(false)
    try {
      await ensureDefaultEmulatorPath()
      const { emulatorPath: resolved } = useSettingsStore.getState()

      if (!resolved?.trim()) {
        setError(t('labPage.noEmulatorPath'))
        return
      }

      const args = ['--rom', labSelectedGame]

      if (hasCustomLua) {
        // Any game: user picked a custom Lua script
        args.push('--lua', customLuaPath)
      } else if (isSfiii) {
        // sfiii3nr1 with no custom: fall back to auto-resolved default training script
        await ensureDefaultTrainingPath(resolved)
        const { trainingPath: resolvedTraining } = useSettingsStore.getState()
        if (resolvedTraining?.trim()) {
          args.push('--lua', resolvedTraining)
        }
      }
      // Other games with no custom script: no --lua argument

      await invoke('start_training_mode', {
        useSidecar: false,
        exePath: resolved,
        args,
        musicVolume: labMusicMuted ? 0 : 127,
      })
      setLaunched(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('labPage.failedToLaunch'))
    } finally {
      setLaunching(false)
    }
  }

  const pickEmulator = async () => {
    try {
      const res = await open({
        multiple: false,
        directory: false,
        title: t('labPage.selectEmulatorExecutable'),
        filters: [{ name: t('labPage.executableFilter'), extensions: ['exe'] }],
      })
      if (typeof res === 'string') setEmulatorPath(res)
    } catch { /* dialog dismissed */ }
  }

  const pickLua = async () => {
    try {
      const res = await open({
        multiple: false,
        directory: false,
        title: t('labPage.selectLuaScript'),
        filters: [{ name: t('labPage.luaScriptsFilter'), extensions: ['lua', 'luac'] }],
      })
      if (typeof res === 'string') setLuaScriptForGame(labSelectedGame, res, 'custom')
    } catch { /* dialog dismissed */ }
  }

  const resetLua = () => setLuaScriptForGame(labSelectedGame, '', 'auto')

  const pickPalettePng = async () => {
    try {
      const res = await open({
        multiple: false,
        directory: false,
        title: t('labPage.selectSpriteSheet'),
        filters: [{ name: t('labPage.pngImagesFilter'), extensions: ['png'] }],
      })
      if (typeof res !== 'string') return
      setPalPngPath(res)
      setPalResult(null)
      setPalError(null)
      // Auto-detect color index from filename (e.g. color1.png → 1)
      const match = res.match(/color(\d+)\.png$/i)
      if (match) setPalColorIndex(parseInt(match[1], 10))
    } catch { /* dismissed */ }
  }

  const handleExtract = async () => {
    if (!palPngPath) return
    setPalExtracting(true)
    setPalResult(null)
    setPalError(null)
    try {
      const result = await invoke<{
        out_path: string
        previews: [number, [number, number, number]][]
        total_palette_entries: number
      }>('extract_palette_to_json', {
        pngPath: palPngPath,
        colorIndex: palColorIndex,
        replicate: palReplicate,
      })
      setPalResult(result)
    } catch (err) {
      setPalError(err instanceof Error ? err.message : String(err))
    } finally {
      setPalExtracting(false)
    }
  }

  return (
    <Page>
      <Heading as="h1">{t('labPage.title')}</Heading>

      <Section title={t('labPage.trainingMode')}>
        <GameSelect
          label={t('labPage.game')}
          value={labSelectedGame}
          onChange={rom => {
            setLabSelectedGame(rom)
            setError(null)
            setLaunched(false)
          }}
        />
        <Row wrap>
          <Button type="button" variant="primary" disabled={launching} onClick={() => void handleLaunch()}>
            <Play size={14} />
            {launching ? t('labPage.launching') : t('labPage.launchTrainingMode')}
          </Button>
          {launched && !error && <Text size="sm" tone="good">{t('labPage.launchedSuccessfully')}</Text>}
        </Row>
        <ErrorText>{error}</ErrorText>
      </Section>

      <Section title={t('labPage.emulator')}>
        <PathPicker
          path={emulatorPath || t('labPage.usingDefaultPath')}
          browseLabel={t('labPage.browseForEmulator')}
          onBrowse={() => void pickEmulator()}
        />
      </Section>

      <Section title={t('labPage.luaScript')}>
        <PathPicker
          path={displayedLuaPath || (isSfiii ? t('labPage.default') : t('labPage.noneSelected'))}
          browseLabel={t('labPage.browseForScript')}
          onBrowse={() => void pickLua()}
        >
          {hasCustomLua && (
            <Button type="button" size="sm" onClick={resetLua}>
              <Trash2 size={13} />
              {isSfiii ? t('labPage.resetToDefault') : t('labPage.removeScript')}
            </Button>
          )}
        </PathPicker>
      </Section>

      <ReplayAppliancePanel gameName={labSelectedGame} />

      <StreamTestPanel />

      {pings && users && <PingCheckPanel pings={pings} users={users} />}

      {SHOW_PALETTE_EXTRACTOR && (
        <Section title={t('labPage.paletteExtractor')} icon={Palette}>
          <PathPicker
            path={palPngPath || t('labPage.noFileSelected')}
            browseLabel={t('labPage.browseForPng')}
            onBrowse={() => void pickPalettePng()}
          />
          {palPngPath && (
            <>
              <Field label={t('labPage.colorIndex')} hint={`→ color${palColorIndex}.json`}>
                <Input
                  type="number"
                  min={0}
                  max={9}
                  value={palColorIndex}
                  onChange={e => setPalColorIndex(parseInt(e.target.value, 10) || 0)}
                  style={{ width: 80 }}
                />
              </Field>
              <Checkbox label={t('labPage.replicateToAllSlots')} checked={palReplicate} onChange={setPalReplicate} />
              <Row>
                <Button type="button" variant="primary" disabled={palExtracting} onClick={() => void handleExtract()}>
                  <Palette size={14} />
                  {palExtracting ? t('labPage.extracting') : t('labPage.extractPalette')}
                </Button>
              </Row>
            </>
          )}
          <ErrorText>{palError}</ErrorText>
          {palResult && (
            <Stack>
              <Row>
                <Text tone="good"><CheckCircle2 size={13} /></Text>
                <Text size="sm" tone="good" mono>{palResult.out_path}</Text>
              </Row>
              <Text size="sm" tone="muted">
                {t('labPage.paletteEntriesFound', { count: palResult.total_palette_entries })}
              </Text>
              <Row wrap gap="md">
                {palResult.previews.map(([slot, [r, g, b]]) => (
                  <Row key={slot}>
                    <span style={{ width: 16, height: 16, borderRadius: 3, background: `rgb(${r},${g},${b})` }} />
                    <Text size="sm" tone="muted" mono>{t('labPage.slotRgb', { slot, r, g, b })}</Text>
                  </Row>
                ))}
              </Row>
            </Stack>
          )}
        </Section>
      )}
    </Page>
  )
}
