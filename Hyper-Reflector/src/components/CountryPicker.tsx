import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CountryFlag } from "./CountryFlag";
import rawCountries from "flag-icons/country.json";
import styled from "@emotion/styled";
import { X } from "lucide-react";
import { IconButton, Input, ListButton, Popover, Row, Stack, Text } from "../ui";

const Wrap = styled.div`
  position: relative;
  width: 200px;

  input { height: ${({ theme }) => theme.control.sm}; }
`;

type Country = { code: string; name: string };

const COUNTRIES: Country[] = (
  rawCountries as Array<{ code: string; name: string; iso: boolean }>
)
  .filter((c) => c.iso)
  .map((c) => ({ code: c.code.toUpperCase(), name: c.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

type CountryPickerProps = {
  value: string | null;
  onChange: (code: string) => void;
  onClear: () => void;
  placeholder?: string;
};

export function CountryPicker({
  value,
  onChange,
  onClear,
  placeholder,
}: CountryPickerProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t("countryPicker.typeCountry");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedCountry = useMemo(
    () => (value ? COUNTRIES.find((c) => c.code === value.toUpperCase()) ?? null : null),
    [value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES.slice(0, 8);
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().startsWith(q),
    ).slice(0, 8);
  }, [query]);

  useEffect(() => {
    if (value) setQuery("");
  }, [value]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const displayValue = selectedCountry && !open ? selectedCountry.name : query;

  return (
    <Wrap ref={containerRef}>
      <Row gap="xs">
        {selectedCountry && <CountryFlag code={selectedCountry.code} />}
        <Input
          type="text"
          aria-label={resolvedPlaceholder}
          placeholder={resolvedPlaceholder}
          value={displayValue}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(e) => setQuery(e.target.value)}
        />
        {value && (
          <IconButton
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t("profilesPage.clear")}
            onClick={() => {
              onClear();
              setQuery("");
            }}
          >
            <X size={13} />
          </IconButton>
        )}
      </Row>
      {open && (
        <Popover style={{ top: "calc(100% + 4px)", left: 0, width: 220 }}>
          <Stack scroll gap="none" pad="xs" style={{ maxHeight: 200 }}>
            {filtered.length === 0 && (
              <Text as="p" size="sm" tone="muted" style={{ padding: 8 }}>{t("countryPicker.noResults")}</Text>
            )}
            {filtered.map((c) => (
              <ListButton
                key={c.code}
                type="button"
                style={{ justifyContent: "flex-start" }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(c.code);
                  setOpen(false);
                }}
              >
                <CountryFlag code={c.code} />
                <Text truncate size="sm">{c.name}</Text>
              </ListButton>
            ))}
          </Stack>
        </Popover>
      )}
    </Wrap>
  );
}
