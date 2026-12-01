import type { Strings } from '../lib/i18n';

interface Props {
  t: Strings;
  nowText: string;
  subtitle: string;
  onSnooze: () => void;
  onDismiss: () => void;
}

export function RingingOverlay({ t, nowText, subtitle, onSnooze, onDismiss }: Props) {
  return (
    <div
      className="animate-alarm fixed inset-0 z-[60] flex flex-col items-center justify-between px-6 pt-[calc(64px+env(safe-area-inset-top))] pb-[calc(44px+env(safe-area-inset-bottom))]"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, rgba(200,162,232,0.36), rgba(184,200,236,0.14) 48%, #07070b 85%)'
      }}
    >
      <div className="text-center">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-purple-100/80">
          {t.alarmTitle}
        </div>
        <div className="mt-1 text-[68px] font-semibold tracking-[-0.03em] tabular-nums leading-none text-white">
          {nowText}
        </div>
        <div className="mt-2 text-sm text-slate-200/80">{subtitle}</div>
      </div>

      <div className="flex w-full max-w-[340px] flex-col gap-2.5">
        <button
          type="button"
          onClick={onSnooze}
          className="rounded-2xl border border-white/25 bg-white/12 py-4 text-base font-semibold text-white backdrop-blur-md active:bg-white/20"
        >
          {t.snooze9m}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-2xl border border-white/40 bg-[#c8a2e8]/30 py-4 text-base font-semibold text-white active:bg-[#c8a2e8]/45"
        >
          {t.dismiss}
        </button>
      </div>
    </div>
  );
}
