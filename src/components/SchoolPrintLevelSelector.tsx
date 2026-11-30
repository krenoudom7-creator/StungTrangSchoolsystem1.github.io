import React from 'react';
import { School } from 'lucide-react';
import {
  SCHOOL_PRINT_LEVEL_PRESETS,
  SchoolPrintLevelPreset,
} from '../utils/examSheetConfig.ts';

interface SchoolPrintLevelSelectorProps {
  currentSchoolTitle: string;
  onSelectPreset: (preset: SchoolPrintLevelPreset) => void;
  className?: string;
}

export const SchoolPrintLevelSelector: React.FC<SchoolPrintLevelSelectorProps> = ({
  currentSchoolTitle,
  onSelectPreset,
  className = '',
}) => {
  return (
    <div
      className={`no-print flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 ${className}`}
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 mr-1">
        <School className="w-3.5 h-3.5 text-blue-900" />
        <span>ឈ្មោះសាលាពេលព្រីន៖</span>
      </span>
      {SCHOOL_PRINT_LEVEL_PRESETS.map((preset) => {
        const isActive = currentSchoolTitle.trim() === preset.schoolTitle.trim();
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelectPreset(preset)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              isActive
                ? 'bg-blue-900 text-amber-300 shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-blue-50 border border-slate-200'
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
};
