export const LANGUAGE_OPTIONS = [
  { value: "English", label: "English" },
  { value: "Hindi", label: "बोलचाल की हिंदी" },
  { value: "Hinglish", label: "Hinglish (Roman)" },
] as const;

export type OutputLanguage = (typeof LANGUAGE_OPTIONS)[number]["value"];

export function defaultLanguage(): OutputLanguage {
  try {
    const saved = localStorage.getItem("wavelength_default_lang");
    return LANGUAGE_OPTIONS.find(({ value }) => value === saved)?.value ?? "English";
  } catch {
    return "English";
  }
}
