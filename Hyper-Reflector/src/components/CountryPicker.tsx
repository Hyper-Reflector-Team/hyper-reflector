import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import styled from "@emotion/styled";
import { X } from "lucide-react";
import { FloatingBox, IconButton, Input, ListButton, Stack, Text } from "../ui";
import { getCountryName, searchCountries, type Country } from "../utils/countries";
import { CountryFlag } from "./CountryFlag";

const Wrap = styled.div`
  position: relative;
  min-width: 0;
`;

/** Sits on top of the box, so that the box never changes size. */
const Inside = styled.span`
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
`;

type CountryPickerProps = {
  value: string | null;
  onChange: (code: string) => void;
  onClear: () => void;
  placeholder?: string;
  /** As wide as what it is in, and as high as other fields. */
  block?: boolean;
};

export function CountryPicker({ value, onChange, onClear, placeholder, block }: CountryPickerProps) {
  const { t } = useTranslation();
  const listId = useId();
  const label = placeholder ?? t("countryPicker.typeCountry");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const countries = open ? searchCountries(query) : [];
  const name = value ? getCountryName(value) : "";

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selected, query]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setSelected(0);
  };
  const pick = (country: Country | undefined) => {
    if (!country) return;
    onChange(country.code);
    close();
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      pick(countries[selected]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (countries.length) setSelected((selected + (e.key === "ArrowDown" ? 1 : -1) + countries.length) % countries.length);
    }
  };

  return (
    <Wrap ref={wrapRef} style={block ? undefined : { width: 200 }}>
      <Input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && countries.length ? `${listId}-${selected}` : undefined}
        autoComplete="off"
        placeholder={open && name ? name : label}
        value={open ? query : name}
        style={{ paddingLeft: value ? 36 : undefined, paddingRight: 34, height: block ? undefined : 26 }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // Typing the whole name counts, even without choosing it from the list.
          const typed = countries.find((c) => c.name.toLowerCase() === query.trim().toLowerCase());
          if (typed) onChange(typed.code);
          close();
        }}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelected(0);
        }}
      />
      {value && (
        <>
          <Inside style={{ left: 11, pointerEvents: "none" }}><CountryFlag code={value} /></Inside>
          <Inside style={{ right: 4 }}>
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              style={{ width: 22, height: 22 }}
              aria-label={t("profilesPage.clear")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onClear();
                close();
                inputRef.current?.blur();
              }}
            >
              <X size={13} />
            </IconButton>
          </Inside>
        </>
      )}
      {open && (
        <FloatingBox anchor={wrapRef} matchWidth onClose={() => inputRef.current?.blur()}>
          {/* Keeps the cursor in the box while the list is scrolled or clicked. */}
          <div onMouseDown={(e) => e.preventDefault()}>
            <Stack ref={listRef} id={listId} role="listbox" scroll gap="none" pad="xs" style={{ maxHeight: 200 }}>
              {countries.length === 0 && (
                <Text as="p" size="sm" tone="muted" style={{ padding: 8 }}>{t("countryPicker.noResults")}</Text>
              )}
              {countries.map((country, i) => (
                <ListButton
                  key={country.code}
                  id={`${listId}-${i}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === selected}
                  selected={i === selected}
                  style={{ justifyContent: "flex-start", flexShrink: 0 }}
                  onClick={() => pick(country)}
                >
                  <CountryFlag code={country.code} />
                  <Text truncate size="sm">{country.name}</Text>
                </ListButton>
              ))}
            </Stack>
          </div>
        </FloatingBox>
      )}
    </Wrap>
  );
}
