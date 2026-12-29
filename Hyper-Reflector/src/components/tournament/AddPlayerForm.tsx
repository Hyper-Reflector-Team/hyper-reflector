import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_PLAYER_NAME_LENGTH } from "../../tournaments/localTournaments";

type AddPlayerFormProps = {
  disabled: boolean;
  onAdd: (name: string) => Promise<boolean>;
};

export function AddPlayerForm({ disabled, onAdd }: AddPlayerFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !name.trim()) return;
    if (await onAdd(name)) setName("");
    inputRef.current?.focus();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-1.5">
      <input
        ref={inputRef}
        type="text"
        value={name}
        maxLength={MAX_PLAYER_NAME_LENGTH}
        placeholder={t("tournamentPage.playerName")}
        aria-label={t("tournamentPage.playerName")}
        onChange={(e) => setName(e.target.value)}
        className="flex-1 text-xs px-2 py-1.5 rounded border outline-none"
        style={{ background: "var(--v2-hover)", borderColor: "var(--v2-border)", color: "var(--v2-text)" }}
      />
      <button
        type="submit"
        disabled={disabled || !name.trim()}
        className="text-xs px-3 py-1.5 rounded transition-colors disabled:opacity-40"
        style={{ background: "var(--v2-accent)", color: "var(--v2-accent-fg)" }}
      >
        {t("tournamentPage.addPlayer")}
      </button>
    </form>
  );
}
