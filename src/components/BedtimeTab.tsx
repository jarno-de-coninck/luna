import { AlarmClock, Check, Coffee, Moon } from 'lucide-react';
import type { Strings } from '../lib/i18n';
import { buildAlarmTimestamps, fmtDur, fmtHM, nextOccurrenceMs, type BedtimeOption, type SleepPrefs } from '../lib/sleep';

const QUICK_WAKE_TIMES = ['06:30', '07:00', '07:30', '08:00', '09:00'];

interface Props {
  t: Strings;
  prefs: SleepPrefs;
  planWake: string;
  bedtimes: BedtimeOption[];
  recommended: BedtimeOption;
  activeBedtime: BedtimeOption;
  onPlanWakeChange: (val: string) => void;
  onSelectCycles: (cycles: number) => void;
  onArmAlarms: () => void;
  onStartNightstand: () => void;
}

export function BedtimeTab({
  t,
  prefs,
  planWake,
  bedtimes,
  recommended,
  activeBedtime,
  onPlanWakeChange,
  onSelectCycles,
  onArmAlarms,
  onStartNightstand
}: Props) {
  const caffeineCutoff = fmtHM(new Date(recommended.bedMs - 8 * 3600000));
  const finalWakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
  const spanMins = Math.max(0, prefs.alarmCount - 1) * prefs.alarmGap;
  const previewTimes = buildAlarmTimestamps(
    finalWakeMs - spanMins * 60000,
    prefs.alarmCount,
    prefs.alarmGap,
    finalWakeMs
  ).map((ms) => fmtHM(new Date(ms)));
  const rangeStr =
    previewTimes.length > 1
      ? `${previewTimes[0]} - ${previewTimes[previewTimes.length - 1]}`
      : previewTimes[0] || planWake;

  return (
    <main className="animate-tab flex flex-col gap-3">
      <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">{t.wantToWakeAt}</div>
            <div className="text-[11px] text-[#84899e]">{t.includesFallAsleep(prefs.latency)}</div>
          </div>
          <input
            type="time"
            value={planWake}
            onChange={(e) => onPlanWakeChange(e.target.value || '07:30')}
            className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1.5 text-[16px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
          />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_WAKE_TIMES.map((timeVal) => (
            <button
              key={timeVal}
              type="button"
              onClick={() => onPlanWakeChange(timeVal)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                planWake === timeVal
                  ? 'border-[#dcc8f5]/70 bg-[#c8a2e8]/22 text-white'
                  : 'border-white/10 bg-white/[0.04] text-[#84899e] active:bg-white/10'
              }`}
            >
              {timeVal}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-[18px] border border-[#dcc8f5]/45 bg-gradient-to-br from-[#c8a2e8]/18 via-[#181926]/80 to-[#14151e]/85 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.36)] backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#e5d4f7]">
            {recommended.cycles === 5 ? t.optimalBedtime : t.nextBestBedtime}
          </span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            {recommended.relativeText}
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-2.5">
          <span className="text-[38px] font-semibold tracking-[-0.03em] tabular-nums leading-none text-white">
            {recommended.time}
          </span>
          <span className="text-xs text-[#cfd4e6]">
            {t.forDurationCycles(fmtDur(recommended.mins), recommended.cycles)}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-[#9ea3b8]">{t.bedtimeHint(recommended.time, planWake)}</p>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] text-[#dce6ff]">
          <Coffee className="h-3 w-3 text-[#c8a2e8]" />
          <span>{t.lastCaffeine(caffeineCutoff)}</span>
        </div>
      </div>

      <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
            {t.allBedtimes}
          </span>
          <span className="text-[11px] text-[#84899e]">{t.wakeLabel(planWake)}</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {bedtimes.map((b) => {
            const selected = b.cycles === activeBedtime.cycles;
            return (
              <button
                key={b.cycles}
                type="button"
                onClick={() => onSelectCycles(b.cycles)}
                className={`relative flex flex-col items-start gap-0.5 rounded-[14px] border p-2.5 text-left transition active:scale-[0.97] ${
                  selected
                    ? 'border-[#dcc8f5]/70 bg-gradient-to-br from-[#c8a2e8]/20 to-[#b8c8ec]/10 shadow-[0_0_20px_rgba(200,162,232,0.16)]'
                    : 'border-white/10 bg-white/[0.035]'
                } ${b.passed ? 'opacity-55' : ''}`}
              >
                {selected && (
                  <span className="absolute top-2.5 right-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#c8a2e8]/30 text-[#f3e8ff]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
                <span className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums leading-tight">
                  {b.time}
                </span>
                <span className="text-[11px] text-[#84899e]">{b.label}</span>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      b.optimal ? 'bg-emerald-300/15 text-emerald-300' : 'bg-white/[0.07] text-[#dce6ff]'
                    }`}
                  >
                    {b.tag}
                  </span>
                  <span className="text-[10px] text-[#84899e]">{b.relativeText}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onArmAlarms}
          className="flex flex-1 items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[14px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
        >
          <AlarmClock className="h-4 w-4 shrink-0" />
          <span className="tabular-nums">
            {prefs.alarmCount > 1 ? t.setAlarmMulti(prefs.alarmCount, rangeStr) : t.setAlarmSingle(rangeStr)}
          </span>
        </button>
        <button
          type="button"
          onClick={onStartNightstand}
          aria-label={t.nightstandMode}
          className="flex w-[52px] shrink-0 items-center justify-center rounded-[15px] border border-white/10 bg-white/[0.06] text-[#e5d4f7] active:bg-white/14"
        >
          <Moon className="h-4 w-4" />
        </button>
      </div>
    </main>
  );
}
