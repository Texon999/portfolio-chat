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
            className="btn-tactile chip-sweep shrink-0 inline-flex min-h-9 items-center gap-1.5 px-3 py-2 rounded-full border text-[13px] font-medium leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50 animate-chip-in"
            style={{
              borderColor: isDark ? "#34313A" : "#DED5D5",
              backgroundColor: isDark ? "#1D1C22" : "#FFFFFF",
              color: isDark ? "#E8E1E1" : "#2E2828",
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
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 w-full max-w-xl mx-auto">
      {chips.map((chip, idx) => (
        <button
          key={chip.entryId}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(chip)}
          className="group btn-tactile chip-sweep relative flex min-h-[54px] items-center justify-between gap-2.5 px-4 py-3.5 sm:px-5 rounded-xl border text-left text-[15px] sm:text-base font-medium leading-snug focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C93B3B] disabled:opacity-50 animate-chip-in"
          style={{
            borderColor: isDark ? "#34313A" : "#DED5D5",
            backgroundColor: isDark ? "#1A1A1F" : "#FFFFFF",
            color: isDark ? "#F0E9E9" : "#211C1C",
            animationDelay: `${80 + idx * 55}ms`,
          }}
        >
          <span className="relative z-10">{chip.label}</span>
          <ArrowUpRightIcon
            size={17}
            className="relative z-10 shrink-0 opacity-55 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            style={{ color: isDark ? "#D45A5A" : "#9E2626" }}
          />
        </button>
      ))}
    </div>
  );
}
