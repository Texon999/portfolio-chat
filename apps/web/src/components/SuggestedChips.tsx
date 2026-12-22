import type { SuggestedChipDto } from "../types/api";
import { ArrowUpRightIcon } from "./Icons";

interface SuggestedChipsProps {
  chips: SuggestedChipDto[];
  onSelect: (chip: SuggestedChipDto) => void;
  disabled: boolean;
  layout?: "grid" | "row";
  isDark: boolean;
}

export function SuggestedChips({
  chips,
  onSelect,
  disabled,
  layout = "grid",
  isDark,
}: SuggestedChipsProps) {
  if (chips.length === 0) return null;

  if (layout === "row") {
    return (
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-1">
        {chips.map((chip, idx) => (
          <button
            key={chip.entryId}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(chip)}
            className="btn-tactile chip-sweep shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50 animate-chip-in"
            style={{
              borderColor: isDark ? "#2A282E" : "#E2DADA",
              backgroundColor: isDark ? "#17171B" : "#FFFFFF",
              color: isDark ? "#CCC4C4" : "#3C3636",
              animationDelay: `${idx * 45}ms`,
            }}
          >
            <span className="relative z-10">{chip.label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg mx-auto">
      {chips.map((chip, idx) => (
        <button
          key={chip.entryId}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(chip)}
          className="group btn-tactile chip-sweep relative flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50 animate-chip-in"
          style={{
            borderColor: isDark ? "#28262C" : "#E2DADA",
            backgroundColor: isDark ? "#16161A" : "#FFFFFF",
            color: isDark ? "#E2DADA" : "#262121",
            animationDelay: `${80 + idx * 55}ms`,
          }}
        >
          <span className="relative z-10 truncate">{chip.label}</span>
          <ArrowUpRightIcon
            size={14}
            className="relative z-10 shrink-0 opacity-45 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            style={{ color: isDark ? "#C93B3B" : "#9E2626" }}
          />
        </button>
      ))}
    </div>
  );
}
