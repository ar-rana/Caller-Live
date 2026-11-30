"use client";

import * as React from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { VOICE_LANGUAGES, languageLabel, type Language } from "@/lib/languages";

/**
 * Searchable dropdown of the languages with a translated voice (VOICE_LANGUAGES),
 * in native script plus English name ("தமிழ் – Tamil"). Search matches the start
 * of either name or the code.
 */
export function LanguagePicker({
  value,
  onValueChange,
  placeholder = "Search languages",
  id,
  name,
  disabled,
  "aria-invalid": ariaInvalid,
}: {
  value: string | null;
  onValueChange: (code: string | null) => void;
  placeholder?: string;
  id?: string;
  /** Submits the selected code with a surrounding <form>. */
  name?: string;
  disabled?: boolean;
  "aria-invalid"?: boolean;
}) {
  const selected = VOICE_LANGUAGES.find((language) => language.code === value) ?? null;

  return (
    <Combobox<Language>
      items={VOICE_LANGUAGES}
      value={selected}
      onValueChange={(language) => onValueChange(language?.code ?? null)}
      itemToStringLabel={(language) => languageLabel(language.code)}
      itemToStringValue={(language) => language.code}
      isItemEqualToValue={(a, b) => a.code === b.code}
      // Match from the start of a name, so "eng" finds English, not B-eng-ali.
      filter={(language, query) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return (
          language.englishName.toLowerCase().startsWith(q) ||
          language.nativeName.toLowerCase().startsWith(q) ||
          language.code.toLowerCase().startsWith(q)
        );
      }}
      name={name}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        className="w-full"
        aria-invalid={ariaInvalid}
        disabled={disabled}
      />
      <ComboboxContent>
        <ComboboxEmpty>No language found.</ComboboxEmpty>
        <ComboboxList>
          {(language: Language) => (
            <ComboboxItem key={language.code} value={language}>
              <span dir={language.dir} className="font-medium">
                {language.nativeName}
              </span>
              {language.nativeName !== language.englishName && (
                <span className="text-muted-foreground">{language.englishName}</span>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
