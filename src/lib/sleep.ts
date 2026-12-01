export type AlarmTone = 'chimes' | 'pulse' | 'radar';

export interface SleepPrefs {
  latency: number;
  cycleLen: number;
  tone: AlarmTone;
  ramp: boolean;
  deadlineOn: boolean;
  deadline: string;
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
  deadline: '07:30'
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function fmtHM(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function fmtDur(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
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
    const [dh, dm] = prefs.deadline.split(':').map(Number);
    const dead = new Date(nowMs);
    dead.setHours(dh, dm, 0, 0);
    if (dead.getTime() <= nowMs + 15 * 60000) dead.setDate(dead.getDate() + 1);
    const availMins = Math.floor((dead.getTime() - fallAsleepMs) / 60000);
    const bestCycles = Math.max(1, Math.floor(availMins / prefs.cycleLen));
    const bestWakeMs = fallAsleepMs + bestCycles * prefs.cycleLen * 60000;
    opts.unshift({
      cycles: bestCycles,
      mins: bestCycles * prefs.cycleLen,
      wakeMs: bestWakeMs <= dead.getTime() ? bestWakeMs : dead.getTime(),
      tag: `Before ${prefs.deadline}`,
      smart: true,
      label: `${bestCycles} cycles · ${fmtDur(bestCycles * prefs.cycleLen)}`
    });
  }

  return opts;
}

export function computeBedtimes(wakeTime: string, prefs: SleepPrefs) {
  const [wh, wm] = (wakeTime || '07:30').split(':').map(Number);
  const target = new Date();
  target.setHours(wh, wm, 0, 0);

  return [6, 5, 4, 3].map((cycles) => {
    const mins = cycles * prefs.cycleLen;
    const bed = new Date(target.getTime() - (mins + prefs.latency) * 60000);
    const tag = cycles === 5 ? 'Optimal' : cycles === 6 ? 'Full' : cycles === 4 ? 'Balanced' : 'Short';
    return {
      cycles,
      time: fmtHM(bed),
      label: `${cycles} cycles · ${fmtDur(mins)}`,
      tag,
      optimal: cycles === 5
    };
  });
}

export function triggerAndroidClockIntent(option: WakeOption): string {
  const d = new Date(option.wakeMs);
  const h = d.getHours();
  const m = d.getMinutes();
  const hm = fmtHM(d);
  const msg = encodeURIComponent(option.cycles ? `${option.cycles} sleep cycles` : 'Power nap');
  navigator.clipboard?.writeText(hm).catch(() => {});
  const intentUrl =
    `intent:#Intent;action=android.intent.action.SET_ALARM;` +
    `i.android.intent.extra.alarm.HOUR=${h};` +
    `i.android.intent.extra.alarm.MINUTES=${m};` +
    `S.android.intent.extra.alarm.MESSAGE=${msg};` +
    `B.android.intent.extra.alarm.SKIP_UI=false;end`;
  window.location.href = intentUrl;
  return hm;
}

export function downloadCalendarAlarm(option: WakeOption): string {
  const d = new Date(option.wakeMs);
  const end = new Date(option.wakeMs + 15 * 60000);
  const fmtIcs = (dt: Date) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//luna//EN',
    'BEGIN:VEVENT',
    `DTSTART:${fmtIcs(d)}`,
    `DTEND:${fmtIcs(end)}`,
    `SUMMARY:Wake up (${option.label})`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Wake up',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `wake-${fmtHM(d).replace(':', '')}.ics`;
  a.click();
  return fmtHM(d);
}
