import { useState } from "react";
import { Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../../external-api/requests";
import type { UserTitleData, V2User } from "../../types";
import { Button, ErrorText, Field, Input, ListButton, Modal, Panel, Row, Stack, Text } from "../../ui";
import { auth } from "../../utils/firebase";
import { validateName } from "../../utils/validation";
import type { ProfileData } from "../profile/types";
import { UserTitle } from "../UserTitle";

type EditProfileDialogProps = {
  profile: ProfileData;
  titles: UserTitleData[];
  onClose: () => void;
  onSaved: (changes: Partial<V2User>) => void;
};

export function EditProfileDialog({ profile, titles, onClose, onSaved }: EditProfileDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(profile.userName ?? "");
  const [title, setTitle] = useState(profile.userTitle ?? null);
  // Hidden until they choose to change it, because others may be watching their screen.
  const [emailShown, setEmailShown] = useState(!profile.gravEmail);
  const [email, setEmail] = useState(profile.gravEmail ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changes: Partial<V2User> = {};
  if (name.trim() !== (profile.userName ?? "")) changes.userName = name.trim();
  if (title && title.title !== profile.userTitle?.title) changes.userTitle = title;
  if (email.trim() !== (profile.gravEmail ?? "")) changes.gravEmail = email.trim();
  const nameError = changes.userName === undefined ? null : validateName(name);
  const canSave = !saving && !nameError && Object.keys(changes).length > 0;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.updateUserData(auth, changes);
      onSaved(changes);
      onClose();
    } catch (err) {
      console.error("Could not save the profile", err);
      setError(t("playerProfilePage.updateFailed"));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("playerProfilePage.editProfile")}
      width={380}
      busy={saving}
      closeLabel={t("tournamentPage.cancel")}
      onClose={onClose}
      footer={
        <>
          <Button type="button" block disabled={saving} onClick={onClose}>{t("tournamentPage.cancel")}</Button>
          <Button type="button" variant="primary" block disabled={!canSave} onClick={() => void save()}>
            <Save size={13} />
            {saving ? t("playerProfilePage.saving") : t("playerProfilePage.save")}
          </Button>
        </>
      }
    >
      <Stack gap="md">
        <Field label={t("playerProfilePage.displayName")} error={nameError}>
          <Input
            type="text"
            value={name}
            maxLength={16}
            data-autofocus
            aria-invalid={!!nameError}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        {emailShown ? (
          <Field label={t("playerProfilePage.gravatarEmail")}>
            <Input
              type="email"
              value={email}
              placeholder={t("playerProfilePage.gravatarPlaceholder")}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        ) : (
          <Stack gap="xs">
            <Text size="sm" tone="muted">{t("playerProfilePage.gravatarEmail")}</Text>
            <Row justify="space-between" style={{ height: 34 }}>
              <Text>{t("playerProfilePage.gravatarSet")}</Text>
              <Button type="button" size="sm" onClick={() => setEmailShown(true)}>{t("playerProfilePage.change")}</Button>
            </Row>
          </Stack>
        )}

        {titles.length > 0 && (
          <Stack gap="xs">
            <Text size="sm" tone="muted">{t("playerProfilePage.titleFlair")}</Text>
            <Panel>
              <Stack scroll gap="none" pad="xs" style={{ maxHeight: 180 }}>
                {titles.map((option) => (
                  <ListButton
                    key={option.title}
                    type="button"
                    selected={title?.title === option.title}
                    aria-pressed={title?.title === option.title}
                    onClick={() => setTitle(option)}
                  >
                    <UserTitle title={option} size="sm" />
                  </ListButton>
                ))}
              </Stack>
            </Panel>
          </Stack>
        )}
        <ErrorText>{error}</ErrorText>
      </Stack>
    </Modal>
  );
}
