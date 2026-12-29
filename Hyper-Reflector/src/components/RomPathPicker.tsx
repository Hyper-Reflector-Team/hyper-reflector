import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "../state/store";
import { ErrorText, Stack, Text } from "../ui";
import { PathPicker } from "./PathPicker";
import { applyRomPath, formatRomPathDisplay } from "../utils/romPaths";

type RomPathStatus = { kind: "success" | "error"; text: string };

export function RomPathPicker() {
  const { t } = useTranslation();
  const romPath = useSettingsStore((s) => s.romPath);
  const setRomPath = useSettingsStore((s) => s.setRomPath);
  const [status, setStatus] = useState<RomPathStatus | null>(null);

  const pickRom = async () => {
    setStatus(null);
    let res: unknown;
    try {
      res = await open({
        multiple: false,
        directory: true,
        title: "Select ROM directory",
      });
    } catch {
      return;
    }

    if (typeof res !== "string") return;

    const sanitized = formatRomPathDisplay(res);
    try {
      await applyRomPath(sanitized);
      setRomPath(sanitized);
      setStatus({ kind: "success", text: sanitized });
    } catch (err) {
      setStatus({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <Stack gap="xs">
      <Text as="p">{t("settingsPage.romDirectory")}</Text>
      <PathPicker
        path={romPath || t("settingsPage.notSet")}
        browseLabel={t("settingsPage.browseRomDirectory")}
        onBrowse={() => void pickRom()}
      />
      {status?.kind === "success" && (
        <Text as="p" size="sm" tone="good" style={{ overflowWrap: "anywhere" }}>
          {t("settingsPage.updatedEmulatorConfig", { path: status.text })}
        </Text>
      )}
      {status?.kind === "error" && <ErrorText>{status.text}</ErrorText>}
    </Stack>
  );
}
