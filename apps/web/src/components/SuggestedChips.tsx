import type { Language, SuggestedChip } from "../types/api";

interface SuggestedChipsProps {
  chips: SuggestedChip[];
  language: Language;
  disabled: boolean;
  onSelect: (chip: SuggestedChip) => void;
}

export function SuggestedChips({
  chips,
  language,
  disabled,
  onSelect,
}: SuggestedChipsProps) {
  if (chips.length === 0) return null;

  return (
    <div
      className="flex flex-wrap gap-2"
      aria-label={
        language === "en" ? "Suggested questions" : "Preguntas sugeridas"
      }
    >
      {chips.map((chip) => (
        <button
          key={chip.entryId}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(chip)}
          className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50 disabled:opacity-50"
        >
          {chip.label[language]}
        </button>
      ))}
    </div>
  );
}
