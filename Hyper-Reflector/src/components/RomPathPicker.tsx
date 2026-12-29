import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { FolderOpen } from "lucide-react";
import { useSettingsStore } from "../state/store";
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
    <div className="space-y-1 py-1">
      <p className="text-sm" style={{ color: "var(--v2-text)" }}>
        {t("settingsPage.romDirectory")}
      </p>
      <p
        className="text-xs font-mono break-all"
        style={{ color: "var(--v2-muted)" }}
      >
        {romPath || t("settingsPage.notSet")}
      </p>
      {status && (
        <p
          className="text-[11px] break-words"
          style={{
            color: status.kind === "success" ? "var(--v2-accent)" : "#f87171",
          }}
        >
          {status.kind === "success"
            ? t("settingsPage.updatedEmulatorConfig", { path: status.text })
            : status.text}
        </p>
      )}
      <button
        type="button"
        onClick={pickRom}
        className="flex items-center gap-1.5 text-xs mt-1 transition-colors"
        style={{ color: "var(--v2-muted)" }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "var(--v2-text)")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "var(--v2-muted)")}
      >
        <FolderOpen size={13} /> {t("settingsPage.browseRomDirectory")}
      </button>
    </div>
  );
}
