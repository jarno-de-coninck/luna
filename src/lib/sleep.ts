export type AlarmTone = 'chimes' | 'pulse' | 'radar';

export interface SleepPrefs {
  latency: number;
  cycleLen: number;
  tone: AlarmTone;
  ramp: boolean;
  deadlineOn: boolean;
  deadline: string;
  alarmCount: number;
  alarmGap: number;
}

export interface WakeOption {
  cycles: number;
  mins: number;
  wakeMs: number;
  tag: string;
  label: string;
  optimal?: boolean;
  smart?: boolean;
}

export interface BedtimeOption {
  cycles: number;
  mins: number;
  bedMs: number;
  wakeMs: number;
  time: string;
  label: string;
  tag: string;
  optimal: boolean;
  passed: boolean;
  relativeText: string;
}

export interface SleepSession {
  date: string;
  wake: string;
  info: string;
}

export const DEFAULT_PREFS: SleepPrefs = {
  latency: 15,
  cycleLen: 90,
  tone: 'chimes',
  ramp: true,
  deadlineOn: false,
  deadline: '07:30',
  alarmCount: 1,
  alarmGap: 3
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function fmtHM(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function fmtDur(mins: number): string {
  const abs = Math.max(0, Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function nextOccurrenceMs(nowMs: number, timeStr: string, minAheadMins = 15): number {
  const [h, m] = (timeStr || '07:30').split(':').map(Number);
  const target = new Date(nowMs);
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= nowMs + minAheadMins * 60000) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export function computeWakeOptions(nowMs: number, prefs: SleepPrefs): WakeOption[] {
  const fallAsleepMs = nowMs + prefs.latency * 60000;
  const opts: WakeOption[] = [
    { cycles: 3, mins: prefs.cycleLen * 3, tag: 'Short', optimal: false },
    { cycles: 4, mins: prefs.cycleLen * 4, tag: 'Balanced', optimal: false },
    { cycles: 5, mins: prefs.cycleLen * 5, tag: 'Optimal', optimal: true },
    { cycles: 6, mins: prefs.cycleLen * 6, tag: 'Full', optimal: false },
    { cycles: 0, mins: 20, tag: 'Nap', optimal: false }
  ].map((o) => ({
    ...o,
    wakeMs: fallAsleepMs + o.mins * 60000,
    label: o.cycles ? `${o.cycles} cycles · ${fmtDur(o.mins)}` : '20m power nap'
  }));

  if (prefs.deadlineOn) {
    const deadMs = nextOccurrenceMs(nowMs, prefs.deadline, 15);
    const availMins = Math.floor((deadMs - fallAsleepMs) / 60000);
    const bestCycles = Math.max(1, Math.floor(availMins / prefs.cycleLen));
    const bestWakeMs = fallAsleepMs + bestCycles * prefs.cycleLen * 60000;
    opts.unshift({
      cycles: bestCycles,
      mins: bestCycles * prefs.cycleLen,
      wakeMs: bestWakeMs <= deadMs ? bestWakeMs : deadMs,
      tag: `Before ${prefs.deadline}`,
      smart: true,
      label: `${bestCycles} cycles · ${fmtDur(bestCycles * prefs.cycleLen)}`
    });
  }

  return opts;
}

export function computeBedtimes(nowMs: number, wakeTime: string, prefs: SleepPrefs): BedtimeOption[] {
  const wakeMs = nextOccurrenceMs(nowMs, wakeTime, 30);

  return [6, 5, 4, 3].map((cycles) => {
    const mins = cycles * prefs.cycleLen;
    const bedMs = wakeMs - (mins + prefs.latency) * 60000;
    const diffMins = Math.round((bedMs - nowMs) / 60000);
    const passed = diffMins < -5;

    let relativeText = 'Go to bed now';
    if (passed) {
      relativeText = `${fmtDur(-diffMins)} ago`;
    } else if (diffMins > 2) {
      relativeText = `in ${fmtDur(diffMins)}`;
    }

    const tag = cycles === 5 ? 'Optimal' : cycles === 6 ? 'Full' : cycles === 4 ? 'Balanced' : 'Short';
    return {
      cycles,
      mins,
      bedMs,
      wakeMs,
      time: fmtHM(new Date(bedMs)),
      label: `${cycles} cycles · ${fmtDur(mins)}`,
      tag,
      optimal: cycles === 5,
      passed,
      relativeText
    };
  });
}

declare global {
  interface Window {
    LunaAndroid?: {
      setAlarm: (hour: number, minute: number, message: string, skipUi: boolean) => boolean;
      setKeepScreenOn: (on: boolean) => void;
    };
  }
}

export function isNativeAndroid(): boolean {
  return typeof window !== 'undefined' && typeof window.LunaAndroid?.setAlarm === 'function';
}

export function setClockAlarms(
  baseWakeMs: number,
  baseLabel: string,
  count = 1,
  gapMins = 3,
  onProgress?: (current: number, total: number, hm: string) => void
): { times: string[]; native: boolean } {
  const total = Math.max(1, Math.min(7, count));
  const times: string[] = [];
  for (let i = 0; i < total; i++) {
    times.push(fmtHM(new Date(baseWakeMs + i * gapMins * 60000)));
  }
  navigator.clipboard?.writeText(times.join(', ')).catch(() => {});

  if (!window.LunaAndroid?.setAlarm) {
    return { times, native: false };
  }

  for (let i = 0; i < total; i++) {
    const targetMs = baseWakeMs + i * gapMins * 60000;
    const d = new Date(targetMs);
    const label = total > 1 ? `${baseLabel} (${i + 1}/${total})` : baseLabel;
    const skipUi = i < total - 1;

    window.setTimeout(() => {
      window.LunaAndroid?.setAlarm(d.getHours(), d.getMinutes(), label, skipUi);
      onProgress?.(i + 1, total, fmtHM(d));
    }, i * 450);
  }

  return { times, native: true };
}

export function downloadCalendarEvent(startMs: number, title: string, filenamePrefix = 'luna'): string {
  const d = new Date(startMs);
  const end = new Date(startMs + 15 * 60000);
  const fmtIcs = (dt: Date) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//luna//EN',
    'BEGIN:VEVENT',
    `DTSTART:${fmtIcs(d)}`,
    `DTEND:${fmtIcs(end)}`,
    `SUMMARY:${title}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const hm = fmtHM(d);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `${filenamePrefix}-${hm.replace(':', '')}.ics`;
  a.click();
  return hm;
}
