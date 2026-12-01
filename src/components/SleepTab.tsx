import { AlarmClock, Calendar, Check, Moon } from 'lucide-react';
import { Toggle } from './Toggle';
import type { Strings } from '../lib/i18n';
import { buildAlarmTimestamps, fmtHM, nextOccurrenceMs, type GuardStatus, type SleepPrefs, type WakeOption } from '../lib/sleep';

export type SleepMode = 'sleep' | 'nap';

interface Props {
  t: Strings;
  nowText: string;
  fallAsleepText: string;
  sleepMode: SleepMode;
  prefs: SleepPrefs;
  wakeOptions: WakeOption[];
  selectedIdx: number;
  selectedOption?: WakeOption;
  smartOption?: WakeOption;
  guardStatus: GuardStatus | null;
  nativeApp: boolean;
  onModeChange: (mode: SleepMode) => void;
  onSelectIdx: (idx: number) => void;
  onDeadlineChange: (val: string) => void;
  onDeadlineToggle: () => void;
  onSetClock: () => void;
  onStartNightstand: () => void;
  onExportCalendar: () => void;
  onCancelAutoAlarm: () => void;
}

export function SleepTab({
  t,
  nowText,
  fallAsleepText,
  sleepMode,
  prefs,
  wakeOptions,
  selectedIdx,
  selectedOption,
  smartOption,
  guardStatus,
  nativeApp,
  onModeChange,
  onSelectIdx,
  onDeadlineChange,
  onDeadlineToggle,
  onSetClock,
  onStartNightstand,
  onExportCalendar,
  onCancelAutoAlarm
}: Props) {
  const activeCount = sleepMode === 'nap' ? 1 : prefs.alarmCount;
  const alarmPreviewTimes = selectedOption
    ? buildAlarmTimestamps(
        selectedOption.wakeMs,
        activeCount,
        prefs.alarmGap,
        sleepMode === 'sleep' && prefs.deadlineOn && selectedOption.smart
          ? nextOccurrenceMs(Date.now(), prefs.deadline, 15)
          : undefined
      ).map((ms) => fmtHM(new Date(ms)))
    : [];
  const selectedTimeStr =
    alarmPreviewTimes.length > 1
      ? `${alarmPreviewTimes[0]} - ${alarmPreviewTimes[alarmPreviewTimes.length - 1]}`
      : alarmPreviewTimes[0] || '';

  return (
    <main className="animate-tab flex flex-col gap-3">
      <div className="py-1.5 text-center">
        <div className="bg-gradient-to-b from-white to-[#cfd7f0] bg-clip-text text-[52px] font-semibold tracking-[-0.04em] tabular-nums leading-none text-transparent">
          {nowText}
        </div>
        <p className="mt-1.5 text-xs text-[#84899e]">{t.asleepAround(fallAsleepText)}</p>
      </div>

      {guardStatus?.autoSetActive && (
        <div className="flex items-center justify-between gap-2 rounded-[14px] border border-emerald-300/30 bg-emerald-300/10 px-3.5 py-2 text-xs">
          <span className="text-emerald-200 tabular-nums">
            {guardStatus.autoCount > 1 ? `${guardStatus.autoCount} alarms` : 'Alarm'} armed:{' '}
            <strong>{guardStatus.autoTime}</strong>
          </span>
          <button
            type="button"
            onClick={onCancelAutoAlarm}
            className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white"
          >
            {t.cancel}
          </button>
        </div>
      )}

      {sleepMode === 'sleep' && (
        <div className="rounded-[16px] border border-white/10 bg-[#14151e]/75 px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.3)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold">{t.latestWake}</div>
              <div className="truncate text-[11px] text-[#84899e]">
                {prefs.deadlineOn && smartOption
                  ? t.bestBefore(fmtHM(new Date(smartOption.wakeMs)), smartOption.cycles)
                  : t.latestWakeSub}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <input
                type="time"
                value={prefs.deadline}
                onChange={(e) => onDeadlineChange(e.target.value || '07:30')}
                className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2 py-1 text-[14px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
              />
              <Toggle checked={prefs.deadlineOn} onChange={onDeadlineToggle} />
            </div>
          </div>
        </div>
      )}

      <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
            {sleepMode === 'sleep' ? t.wakeTimes : t.napTimes}
          </span>
          <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-semibold">
            {(['sleep', 'nap'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onModeChange(mode)}
                className={`rounded-full px-2.5 py-0.5 transition ${
                  sleepMode === mode ? 'bg-[#c8a2e8]/25 text-white' : 'text-[#84899e]'
                }`}
              >
                {mode === 'sleep' ? t.modeSleep : t.modeNap}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {wakeOptions.map((opt, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={`${sleepMode}-${idx}-${opt.tag}`}
                type="button"
                onClick={() => onSelectIdx(idx)}
                className={`relative flex flex-col items-start gap-0.5 rounded-[14px] border p-2.5 text-left transition active:scale-[0.97] ${
                  active
                    ? 'border-[#dcc8f5]/70 bg-gradient-to-br from-[#c8a2e8]/20 to-[#b8c8ec]/10 shadow-[0_0_20px_rgba(200,162,232,0.18)]'
                    : 'border-white/10 bg-white/[0.035]'
                }`}
              >
                {active && (
                  <span className="absolute top-2.5 right-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#c8a2e8]/30 text-[#f3e8ff]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
                <span className="text-[23px] font-semibold tracking-[-0.02em] tabular-nums leading-tight">
                  {fmtHM(new Date(opt.wakeMs))}
                </span>
                <span className="text-[11px] text-[#84899e]">{opt.label}</span>
                <span
                  className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    opt.smart
                      ? 'bg-[#c8a2e8]/25 text-purple-100'
                      : opt.optimal
                        ? 'bg-emerald-300/15 text-emerald-300'
                        : 'bg-white/[0.07] text-[#dce6ff]'
                  }`}
                >
                  {opt.tag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {nativeApp ? (
        <>
          <button
            type="button"
            onClick={onSetClock}
            className="flex w-full items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
          >
            <AlarmClock className="h-4 w-4" />
            <span>
              {activeCount > 1 ? t.setAlarmMulti(activeCount, selectedTimeStr) : t.setAlarmSingle(selectedTimeStr)}
            </span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onStartNightstand}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
            >
              <Moon className="h-3.5 w-3.5" />
              {t.nightstandMode}
            </button>
            <button
              type="button"
              onClick={onExportCalendar}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
            >
              <Calendar className="h-3.5 w-3.5" />
              {t.calendarAlert}
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={onStartNightstand}
            className="flex w-full items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
          >
            <Moon className="h-4 w-4" />
            <span>{t.armNightstand(selectedTimeStr)}</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSetClock}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
            >
              <AlarmClock className="h-3.5 w-3.5" />
              {t.setInClock}
            </button>
            <button
              type="button"
              onClick={onExportCalendar}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
            >
              <Calendar className="h-3.5 w-3.5" />
              {t.calendarAlert}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
