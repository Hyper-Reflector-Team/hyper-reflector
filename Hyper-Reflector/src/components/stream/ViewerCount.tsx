import { Eye } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Row, Text } from "../../ui";

export function ViewerCount({ count }: { count?: number }) {
  const { t } = useTranslation();
  if (count === undefined) return null;
  const label = t("stream.watchingCount", { count });

  return (
    <Row gap="xs" title={label}>
      <Eye size={14} />
      <Text size="sm" tone="muted">{label}</Text>
    </Row>
  );
}
