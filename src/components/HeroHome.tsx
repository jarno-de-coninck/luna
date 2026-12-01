import { AlarmClock, Check, Minus, Moon, Plus } from 'lucide-react';
import {
  buildAlarmTimestamps,
  fmtDur,
  fmtHM,
  hapticTap,
  nextOccurrenceMs,
  pad2,
  type BedtimeOption,
  type GuardStatus,
  type SleepPrefs
} from '../lib/sleep';

interface Props {
  mode: 'wake' | 'now';
  nowMs: number;
  prefs: SleepPrefs;
  planWake: string;
  cycles: number;
  activeBedtime: BedtimeOption;
  guardStatus: GuardStatus | null;
  onPlanWakeChange: (val: string) => void;
  onSelectCycles: (cycles: number) => void;
  onArmAlarms: () => void;
  onCancelAlarms: () => void;
  onStartNightstand: () => void;
}

const DURATION_OPTIONS = [
  { cycles: 4, label: 'Short' },
  { cycles: 5, label: 'Ideal' },
  { cycles: 6, label: 'Long' }
];

function stepTime(hhmm: string, deltaMins: number): string {
  const [h, m] = (hhmm || '07:30').split(':').map(Number);
  const total = (((h || 0) * 60 + (m || 0) + deltaMins) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export function HeroHome({
  mode,
  nowMs,
  prefs,
  planWake,
  cycles,
  activeBedtime,
  guardStatus,
  onPlanWakeChange,
  onSelectCycles,
  onArmAlarms,
  onCancelAlarms,
  onStartNightstand
}: Props) {
  const isNow = mode === 'now';
  const spanMins = Math.max(0, prefs.alarmCount - 1) * prefs.alarmGap;

  let displayWakeStr = planWake;
  let previewTimes: string[] = [];

  if (isNow) {
    const firstWakeMs = nowMs + (prefs.latency + cycles * prefs.cycleLen) * 60000;
    displayWakeStr = fmtHM(new Date(firstWakeMs));
    previewTimes = buildAlarmTimestamps(firstWakeMs, prefs.alarmCount, prefs.alarmGap).map((ms) =>
      fmtHM(new Date(ms))
    );
  } else {
    const finalWakeMs = nextOccurrenceMs(nowMs, planWake, 30);
    const firstAlarmMs = finalWakeMs - spanMins * 60000;
    previewTimes = buildAlarmTimestamps(firstAlarmMs, prefs.alarmCount, prefs.alarmGap, finalWakeMs).map((ms) =>
      fmtHM(new Date(ms))
    );
  }

  const rangeStr =
    previewTimes.length > 1
      ? `${previewTimes[0]} - ${previewTimes[previewTimes.length - 1]}`
      : previewTimes[0] || displayWakeStr;

  const alarmSummary =
    prefs.alarmCount > 1 ? `${prefs.alarmCount} alarms · ${rangeStr}` : `1 alarm · ${rangeStr}`;

  const isArmedActive = Boolean(guardStatus?.autoSetActive);
  const armedMatchesCurrent = isArmedActive && guardStatus?.autoTime === rangeStr;

  return (
    <main className="animate-tab flex flex-1 flex-col justify-between pt-2 pb-1">
      {/* Centered Hero Clock */}
      <div className="my-auto flex w-full flex-col items-center space-y-5 text-center">
        <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#84899e]">
          {isNow ? 'Wake up at' : 'Wake up'}
        </div>

        {/* Giant Clock + Inline Step Buttons */}
        <div className="flex items-center justify-center gap-4">
          {!isNow && (
            <button
              type="button"
              aria-label="Earlier 15 minutes"
              onClick={() => {
                hapticTap();
                onPlanWakeChange(stepTime(planWake, -15));
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-[#cfd4e6] transition active:scale-95 active:bg-white/15"
            >
              <Minus className="h-4 w-4" />
            </button>
          )}

          <label className="relative select-none cursor-pointer">
            <span className="block text-[68px] font-light leading-none tracking-[-0.04em] tabular-nums text-white">
              {displayWakeStr}
            </span>
            {!isNow && (
              <input
                type="time"
                aria-label="Wake up time"
                value={planWake}
                onChange={(e) => {
                  if (e.target.value) onPlanWakeChange(e.target.value);
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            )}
          </label>

          {!isNow && (
            <button
              type="button"
              aria-label="Later 15 minutes"
              onClick={() => {
                hapticTap();
                onPlanWakeChange(stepTime(planWake, 15));
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-[#cfd4e6] transition active:scale-95 active:bg-white/15"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Glowing Bedtime Pill + Alarm Count Line */}
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-xs tabular-nums">
            <Moon className="h-3.5 w-3.5 text-[#c8a2e8]" />
            {isNow ? (
              <>
                <span className="font-medium text-white">Sleep now</span>
                <span className="text-[#6e7389]">·</span>
                <span className="text-emerald-300">{cycles} cycles</span>
              </>
            ) : (
              <>
                <span className="font-medium text-white">Bed {activeBedtime.time}</span>
                <span className="text-[#6e7389]">·</span>
                <span className={activeBedtime.passed ? 'text-[#84899e]' : 'text-emerald-300'}>
                  {activeBedtime.relativeText}
                </span>
              </>
            )}
          </div>

          <div className="text-xs tabular-nums text-[#6e7389]">{alarmSummary}</div>
        </div>

        {/* Duration Cards (6h Short / 7h 30m Ideal / 9h Long) */}
        <div className="grid w-full grid-cols-3 gap-2.5 pt-2">
          {DURATION_OPTIONS.map((opt) => {
            const on = cycles === opt.cycles;
            return (
              <button
                key={opt.cycles}
                type="button"
                onClick={() => {
                  hapticTap();
                  onSelectCycles(opt.cycles);
                }}
                className={`rounded-[18px] border px-2 py-3.5 text-center tabular-nums transition active:scale-[0.97] ${
                  on
                    ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/22 text-white shadow-[0_0_24px_rgba(200,162,232,0.18)]'
                    : 'border-white/10 bg-white/[0.03] text-[#9ea3b8]'
                }`}
              >
                <div className={`text-[15px] font-semibold leading-tight ${on ? 'text-white' : 'text-[#cfd4e6]'}`}>
                  {fmtDur(opt.cycles * prefs.cycleLen)}
                </div>
                <div className={`mt-0.5 text-xs ${on ? 'text-[#e5d4f7]' : 'text-[#6e7389]'}`}>{opt.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Action Dock */}
      <div className="space-y-2.5 pt-4">
        {isArmedActive && !armedMatchesCurrent && (
          <div className="flex items-center justify-between gap-2 rounded-[14px] border border-emerald-300/30 bg-emerald-300/10 px-3.5 py-2 text-xs">
            <span className="tabular-nums text-emerald-200">
              Active: <strong>{guardStatus?.autoTime}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onCancelAlarms();
              }}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white"
            >
              Cancel
            </button>
          </div>
        )}

        <div className="flex gap-2.5">
          {armedMatchesCurrent ? (
            <button
              type="button"
              onClick={() => {
                hapticTap();
                onCancelAlarms();
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-[16px] border border-emerald-300/45 bg-emerald-500/20 py-3.5 text-[14px] font-semibold text-emerald-200 transition active:scale-[0.98]"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>Armed · Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onArmAlarms}
              className="flex flex-1 items-center justify-center gap-2 rounded-[16px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/36 py-3.5 text-[14px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] transition active:scale-[0.98]"
            >
              <AlarmClock className="h-4 w-4 shrink-0" />
              <span>{prefs.alarmCount > 1 ? 'Set alarms' : 'Set alarm'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStartNightstand}
            aria-label="Nightstand mode"
            className="flex w-[52px] shrink-0 items-center justify-center rounded-[16px] border border-white/10 bg-white/[0.05] text-[#c8a2e8] transition active:scale-95 active:bg-white/12"
          >
            <Moon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </main>
  );
}
