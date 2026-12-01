import { useState } from 'react';
import { Volume2, Plus, X } from 'lucide-react';
import { fmtDur } from '../lib/sleep';
import type { Strings } from '../lib/i18n';

interface Props {
  t: Strings;
  nowText: string;
  alarmText: string;
  cycleText: string;
  remainingMins: number;
  wakeLockStatus: string;
  noiseOn: boolean;
  onToggleNoise: () => void;
  onShift10: () => void;
  onCancel: () => void;
}

const DIM_LEVELS = [0.92, 0.28, 0.06];

export function NightstandView({
  t,
  nowText,
  alarmText,
  cycleText,
  remainingMins,
  wakeLockStatus,
  noiseOn,
  onToggleNoise,
  onShift10,
  onCancel
}: Props) {
  const [dimIdx, setDimIdx] = useState(0);
  const opacity = DIM_LEVELS[dimIdx];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black px-6 pt-[calc(28px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))] text-center">
      <div
        className="flex items-center gap-2 text-[11px] text-slate-500 transition-opacity duration-300"
        style={{ opacity }}
      >
        <span className="text-emerald-300/80">{wakeLockStatus}</span>
        <span>&middot;</span>
        <span>{cycleText}</span>
      </div>

      <button
        type="button"
        onClick={() => setDimIdx((d) => (d + 1) % DIM_LEVELS.length)}
        className="cursor-pointer border-0 bg-transparent p-0 text-center transition-opacity duration-300 focus:outline-none"
        style={{ opacity }}
      >
        <div className="text-[76px] font-extralight tracking-[-0.04em] tabular-nums leading-none text-slate-100">
          {nowText}
        </div>
        <div className="mt-3 text-sm font-semibold text-[#c8a2e8]">{t.alarmAt(alarmText)}</div>
        <div className="mt-1 text-xs text-slate-500">{t.remaining(fmtDur(Math.max(0, remainingMins)))}</div>
        <div className="mt-4 text-[11px] text-slate-600">{t.tapToDim}</div>
      </button>

      <div
        className="flex w-full max-w-[340px] flex-col gap-2 transition-opacity duration-300"
        style={{ opacity }}
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleNoise}
            className={`flex items-center justify-center gap-1.5 rounded-[13px] border px-3 py-3 text-xs font-semibold transition ${
              noiseOn
                ? 'border-[#c8a2e8] bg-[#c8a2e8]/15 text-white'
                : 'border-white/10 bg-white/5 text-slate-300'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            {t.brownNoise}
          </button>
          <button
            type="button"
            onClick={onShift10}
            className="flex items-center justify-center gap-1.5 rounded-[13px] border border-white/10 bg-white/5 px-3 py-3 text-xs font-semibold text-slate-300 active:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.plus10}
          </button>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center justify-center gap-1.5 rounded-[13px] border border-red-400/30 bg-white/5 px-3 py-3 text-xs font-semibold text-red-300 active:bg-red-500/10"
        >
          <X className="h-3.5 w-3.5" />
          {t.cancel}
        </button>
      </div>
    </div>
  );
}
