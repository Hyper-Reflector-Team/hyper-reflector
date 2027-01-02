// TODO: add ranked queue settings, IE: region or ping / elo limits for fine grain control
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import styled from "@emotion/styled";
import { useTheme } from "@emotion/react";
import { FolderOpen, LogOut, Play, Square, Volume2, VolumeX } from "lucide-react";
import { logout } from "../utils/firebase";
import { useSettingsStore } from "../state/store";
import { RomPathPicker } from "../components/RomPathPicker";
import { CHAT_COLORS, type ChatColor } from "../chatColors";
import {
  Button, ChatMessage, Divider, Grid, IconButton, ListButton, Page, Row, Section, Select, Stack, Switch, Text,
  themes, useUiTheme,
} from "../ui";

type SettingsPageProps = {
  /** Leave out when nobody is signed in. */
  onLogout?: () => void;
};

const DELAYS = ["0", "1", "2", "3", "4", "5", "6", "7"];
const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "ja", label: "日本語" },
];

type SettingProps = { label: string; hint?: string; children: React.ReactNode };

function Setting({ label, hint, children }: SettingProps) {
  return (
    <Row justify="space-between" gap="lg">
      <div style={{ minWidth: 0 }}>
        <Text as="p">{label}</Text>
        {hint && <Text as="p" size="sm" tone="muted">{hint}</Text>}
      </div>
      {children}
    </Row>
  );
}

type SettingSelectProps = {
  label: string;
  hint?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

function SettingSelect({ label, hint, value, options, onChange }: SettingSelectProps) {
  return (
    <Setting label={label} hint={hint}>
      <Select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: "auto", minWidth: 80, maxWidth: 240, flexShrink: 0 }}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </Setting>
  );
}

const SwatchButton = styled.button`
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 50%;
  outline-offset: 1px;
  cursor: pointer;

  &[aria-pressed="true"], &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.text}; }
`;

type ColorSettingProps = {
  label: string;
  setting: "chatText" | "nameSelf" | "nameOther";
  options: ChatColor[];
};

function ColorSetting({ label, setting, options }: ColorSettingProps) {
  const { t } = useTranslation();
  const current = useTheme().colors[setting];
  const { themeId, setOverride } = useUiTheme();
  const own = (themes.find(({ id }) => id === themeId) ?? themes[0]).colors[setting];
  return (
    <Setting label={label}>
      <Row wrap gap="xs" justify="end">
        {[{ name: t("settingsPage.themeColor"), color: own }, ...options].map(({ name, color }) => (
          <SwatchButton
            key={name}
            type="button"
            title={name}
            aria-label={`${label}: ${name}`}
            aria-pressed={current === color}
            onClick={() => setOverride(setting, color === own ? undefined : color)}
            style={{ backgroundColor: color }}
          />
        ))}
      </Row>
    </Setting>
  );
}

type SoundSettingProps = {
  label: string;
  enabled: boolean;
  path: string;
  onToggle: (enabled: boolean) => void;
  onPick: () => void;
  onPlay: () => void;
  onStop: () => void;
};

function SoundSetting({ label, enabled, path, onToggle, onPick, onPlay, onStop }: SoundSettingProps) {
  const { t } = useTranslation();
  return (
    <Stack>
      <Setting label={label}>
        <Switch label={label} checked={enabled} onChange={onToggle} />
      </Setting>
      {enabled && (
        <Row>
          <Text size="sm" tone="muted" truncate title={path} style={{ flex: 1 }}>{path || t("settingsPage.default")}</Text>
          <Button type="button" size="sm" onClick={onPick}>
            <FolderOpen size={13} /> {t("settingsPage.browse")}
          </Button>
          <IconButton type="button" size="sm" title={t("settingsPage.preview")} aria-label={t("settingsPage.preview")} onClick={onPlay}>
            <Play size={12} />
          </IconButton>
          <IconButton type="button" size="sm" title={t("settingsPage.stop")} aria-label={t("settingsPage.stop")} onClick={onStop}>
            <Square size={12} />
          </IconButton>
        </Row>
      )}
    </Stack>
  );
}

// Wide enough for both of their labels, so these buttons keep their size.
const ResetButton = styled(Button)`
  flex-shrink: 0;
  min-width: 150px;
`;

const MuteAllButton = styled(Button)`
  min-width: 108px;
`;

const SoundList = styled(Stack)`
  gap: ${({ theme }) => theme.space.md};
  &[inert] { opacity: 0.45; }
`;

const ThemeButton = styled(ListButton)`
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};

  &, &:hover {
    background: ${({ theme, selected }) => selected && `color-mix(in srgb, ${theme.colors.accent} 20%, ${theme.colors.panel})`};
  }
  &:not([aria-pressed="true"]):not(:hover) { background: ${({ theme }) => theme.colors.raised}; }
`;

const PaletteStrip = styled.span`
  display: flex;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radius.sm};

  span { width: 9px; height: 16px; }
`;

const ChatPreview = styled.div`
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
`;

// ── Main component ─────────────────────────────────────────────────────────────

export function SettingsPage({ onLogout }: SettingsPageProps = {}) {
  const { t } = useTranslation();
  const [resetConfirm, setResetConfirm] = useState(false);
  // ── Store reads ──────────────────────────────────────────────────────────────
  const ggpoDelay = useSettingsStore((s) => s.ggpoDelay);
  const setGgpoDelay = useSettingsStore((s) => s.setGgpoDelay);
  const appLanguage = useSettingsStore((s) => s.appLanguage);
  const setAppLanguage = useSettingsStore((s) => s.setAppLanguage);
  const notifChallengeSound = useSettingsStore((s) => s.notifChallengeSound);
  const setNotifChallengeSound = useSettingsStore(
    (s) => s.setNotifChallengeSound,
  );
  const notifChallengeSoundPath = useSettingsStore(
    (s) => s.notifChallengeSoundPath,
  );
  const setNotifChallengeSoundPath = useSettingsStore(
    (s) => s.setNotifChallengeSoundPath,
  );
  const notifiAtSound = useSettingsStore((s) => s.notifiAtSound);
  const setNotifAtSound = useSettingsStore((s) => s.setNotifAtSound);
  const notifAtSoundPath = useSettingsStore((s) => s.notifAtSoundPath);
  const setNotifAtSoundPath = useSettingsStore((s) => s.setNotifAtSoundPath);
  const winSound = useSettingsStore((s) => s.winSound);
  const setWinSound = useSettingsStore((s) => s.setWinSound);
  const winSoundPath = useSettingsStore((s) => s.winSoundPath);
  const eloSound = useSettingsStore((s) => s.eloSound);
  const setEloSound = useSettingsStore((s) => s.setEloSound);
  const allMuted = useSettingsStore((s) => s.allSoundsMuted);
  const setAllMuted = useSettingsStore((s) => s.setAllSoundsMuted);
  const setWinSoundPath = useSettingsStore((s) => s.setWinSoundPath);
  const labMusicMuted = useSettingsStore((s) => s.labMusicMuted);
  const setLabMusicMuted = useSettingsStore((s) => s.setLabMusicMuted);
  const streamMatches = useSettingsStore((s) => s.streamMatches);
  const setStreamMatches = useSettingsStore((s) => s.setStreamMatches);
  const allowOpponentStream = useSettingsStore((s) => s.allowOpponentStream);
  const setAllowOpponentStream = useSettingsStore((s) => s.setAllowOpponentStream);

  const theme = useTheme();
  const { themeId, setThemeId, setOverride } = useUiTheme();

  // ── Helpers ──────────────────────────────────────────────────────────────────
  const handleLogout = async () => {
    await logout();
    onLogout?.();
  };

  const pickSound = async (set: (p: string) => void) => {
    try {
      const res = await open({
        multiple: false,
        directory: false,
        title: "Select a sound file",
        filters: [{ name: "Audio", extensions: ["mp3", "wav"] }],
      });
      if (typeof res === "string") set(res);
    } catch {
      /* dismissed */
    }
  };

  const playSound = async (path: string) => {
    if (!path) return;
    try {
      await invoke("play_sound", { path });
    } catch {
      /* no-op */
    }
  };

  const stopSound = async () => {
    try {
      await invoke("stop_sound");
    } catch {
      /* no-op */
    }
  };

  const handleReset = async () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      return;
    }
    try {
      const store = useSettingsStore as typeof useSettingsStore & {
        persist?: { clearStorage?: () => void };
      };
      await store.persist?.clearStorage?.();
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  const patternOptions = [
    { value: "0", label: t("settingsPage.patternOff") },
    { value: "0.1", label: t("settingsPage.patternSubtle") },
    { value: "0.2", label: t("settingsPage.patternMedium") },
    { value: "0.4", label: t("settingsPage.patternStrong") },
    { value: "1", label: t("settingsPage.patternFull") },
  ];

  return (
    <Page title={t("nav.settings")}>
      <Section title={t("settingsPage.gameplay")}>
        <SettingSelect
          label={t("settingsPage.ggpoDelay")}
          hint={t("settingsPage.ggpoDelayHint")}
          value={ggpoDelay}
          options={DELAYS.map((d) => ({ value: d, label: d }))}
          onChange={setGgpoDelay}
        />
        <Setting label={t("settingsPage.muteMusic")} hint={t("settingsPage.muteMusicHint")}>
          <Switch label={t("settingsPage.muteMusic")} checked={labMusicMuted} onChange={setLabMusicMuted} />
        </Setting>
      </Section>

      <Section title={t("settingsPage.streaming")}>
        <Setting label={t("settingsPage.streamMatches")} hint={t("settingsPage.streamMatchesHint")}>
          <Switch label={t("settingsPage.streamMatches")} checked={streamMatches} onChange={setStreamMatches} />
        </Setting>
        <Setting
          label={t("settingsPage.allowOpponentStream")}
          hint={t(streamMatches ? "settingsPage.allowOpponentStreamImplied" : "settingsPage.allowOpponentStreamHint")}
        >
          <Switch
            label={t("settingsPage.allowOpponentStream")}
            checked={streamMatches || allowOpponentStream}
            disabled={streamMatches}
            onChange={setAllowOpponentStream}
          />
        </Setting>
      </Section>

      <Section
        title={t("settingsPage.sounds")}
        accessory={
          <MuteAllButton
            type="button"
            size="sm"
            aria-pressed={allMuted}
            onClick={() => {
              setAllMuted(!allMuted);
              if (!allMuted) void stopSound();
            }}
          >
            {allMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            {t(allMuted ? "settingsPage.unmuteAll" : "settingsPage.muteAll")}
          </MuteAllButton>
        }
      >
        <SoundList inert={allMuted}>
          <SoundSetting
            label={t("settingsPage.challengeReceived")}
            enabled={notifChallengeSound}
            path={notifChallengeSoundPath}
            onToggle={setNotifChallengeSound}
            onPick={() => pickSound(setNotifChallengeSoundPath)}
            onPlay={() => playSound(notifChallengeSoundPath)}
            onStop={stopSound}
          />
          <Divider />
          <SoundSetting
            label={t("settingsPage.mentionInChat")}
            enabled={notifiAtSound}
            path={notifAtSoundPath}
            onToggle={setNotifAtSound}
            onPick={() => pickSound(setNotifAtSoundPath)}
            onPlay={() => playSound(notifAtSoundPath)}
            onStop={stopSound}
          />
          <Divider />
          <SoundSetting
            label={t("settingsPage.matchWin")}
            enabled={winSound}
            path={winSoundPath}
            onToggle={setWinSound}
            onPick={() => pickSound(setWinSoundPath)}
            onPlay={() => playSound(winSoundPath)}
            onStop={stopSound}
          />
          <Divider />
          <Setting label={t("settingsPage.eloSound")} hint={t("settingsPage.eloSoundHint")}>
            <Switch label={t("settingsPage.eloSound")} checked={eloSound} onChange={setEloSound} />
          </Setting>
        </SoundList>
      </Section>

      <Section title={t("settingsPage.appearance")}>
        <Text as="p">{t("settingsPage.theme")}</Text>
        <Grid minWidth="200px">
          {themes.map((option) => (
            <ThemeButton
              key={option.id}
              type="button"
              selected={option.id === themeId}
              aria-pressed={option.id === themeId}
              onClick={() => setThemeId(option.id)}
            >
              {option.name}
              <PaletteStrip aria-hidden>
                {Object.entries(option.palette).map(([key, color]) => <span key={key} style={{ background: color }} />)}
              </PaletteStrip>
            </ThemeButton>
          ))}
        </Grid>

        <Divider />
        <Text as="p" bold>{t("settingsPage.chatColors")}</Text>
        <ColorSetting
          label={t("settingsPage.chatText")}
          setting="chatText"
          options={CHAT_COLORS[theme.scheme].text}
        />
        <ColorSetting
          label={t("settingsPage.myUsername")}
          setting="nameSelf"
          options={CHAT_COLORS[theme.scheme].names}
        />
        <ColorSetting
          label={t("settingsPage.othersNames")}
          setting="nameOther"
          options={CHAT_COLORS[theme.scheme].names}
        />
        <ChatPreview>
          <Stack gap="md">
            <ChatMessage name={t("settingsPage.previewYourName")} time="12:00" isSelf>
              {t("settingsPage.previewHello")}
            </ChatMessage>
            <ChatMessage name={t("settingsPage.previewOpponent")} time="12:01">
              {t("settingsPage.previewGG")}
            </ChatMessage>
          </Stack>
        </ChatPreview>

        <Divider />
        <Text as="p" bold>{t("settingsPage.background")}</Text>
        <SettingSelect
          label={t("settingsPage.patternOverlay")}
          hint={t("settingsPage.patternOverlayHint")}
          value={String(theme.pattern.opacity)}
          options={patternOptions}
          onChange={(v) => setOverride("patternOpacity", v)}
        />

        <Divider />
        <SettingSelect
          label={t("settingsPage.language")}
          value={appLanguage}
          options={LANGUAGES}
          onChange={setAppLanguage}
        />
      </Section>

      <Section title={t(onLogout ? "settingsPage.filesAndAccount" : "settingsPage.files")}>
        <RomPathPicker />
        {onLogout && (
          <>
            <Divider />
            <Setting label={t("settingsPage.account")}>
              <Button type="button" size="sm" onClick={() => void handleLogout()}>
                <LogOut size={13} /> {t("settingsPage.signOut")}
              </Button>
            </Setting>
          </>
        )}
        <Divider />
        <Setting label={t("settingsPage.resetAllSettings")} hint={t("settingsPage.resetHint")}>
          <ResetButton
            type="button"
            size="sm"
            variant={resetConfirm ? "danger" : "secondary"}
            onClick={() => void handleReset()}
            onBlur={() => setResetConfirm(false)}
          >
            {t(resetConfirm ? "settingsPage.resetConfirm" : "settingsPage.reset")}
          </ResetButton>
        </Setting>
      </Section>
    </Page>
  );
}
