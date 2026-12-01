import { detectLang, type Lang, type LangSetting, type Strings } from './i18n';

export type AlarmTone = 'chimes' | 'pulse' | 'radar';
export type OledStyle = 'soft' | 'dim' | 'red' | 'blackout';

export interface NightNotif {
  key: string;
  app: string;
  title: string;
  time: string;
}

export interface NightstandPerms {
  dnd: boolean;
  notifAccess: boolean;
}

export interface SleepPrefs {
  lang: LangSetting;
  latency: number;
  cycleLen: number;
  tone: AlarmTone;
  ramp: boolean;
  deadlineOn: boolean;
  deadline: string;
  alarmCount: number;
  alarmGap: number;
  guardEnabled: boolean;
  reminderEnabled: boolean;
  guardStartTime: string;
  guardIdleMins: number;
  nightSilenceNotifs: boolean;
  nightShowNotifs: boolean;
  nightOledStyle: OledStyle;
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
  mins?: number;
}

export function resolveLang(setting: LangSetting): Lang {
  return setting === 'auto' ? detectLang() : setting;
}

export function hapticTap(): void {
  if (navigator.vibrate) {
    try {
      navigator.vibrate(10);
    } catch {
      // Ignore
    }
  }
}

export function getDefaultPrefs(): SleepPrefs {
  return {
    lang: 'auto',
    latency: 15,
    cycleLen: 90,
    tone: 'chimes',
    ramp: true,
    deadlineOn: false,
    deadline: '07:30',
    alarmCount: 1,
    alarmGap: 3,
    guardEnabled: true,
    reminderEnabled: true,
    guardStartTime: '23:00',
    guardIdleMins: 60,
    nightSilenceNotifs: true,
    nightShowNotifs: true,
    nightOledStyle: 'dim'
  };
}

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

// Always returns exactly 4 sleep options (2x2 grid, fits on 1 screen without scrolling)
export function computeSleepOptions(nowMs: number, prefs: SleepPrefs, t: Strings): WakeOption[] {
  const fallAsleepMs = nowMs + prefs.latency * 60000;
  const baseCycles = [
    { cycles: 3, tag: t.tagShort, optimal: false },
    { cycles: 4, tag: t.tagBalanced, optimal: false },
    { cycles: 5, tag: t.tagOptimal, optimal: true },
    { cycles: 6, tag: t.tagFull, optimal: false }
  ];

  const opts: WakeOption[] = baseCycles.map((o) => {
    const mins = prefs.cycleLen * o.cycles;
    return {
      cycles: o.cycles,
      mins,
      wakeMs: fallAsleepMs + mins * 60000,
      tag: o.tag,
      optimal: o.optimal,
      label: `${t.cycleCount(o.cycles)} · ${fmtDur(mins)}`
    };
  });

  if (prefs.deadlineOn) {
    const deadMs = nextOccurrenceMs(nowMs, prefs.deadline, 15);
    const availMins = Math.floor((deadMs - fallAsleepMs) / 60000);
    const bestCycles = Math.max(1, Math.floor(availMins / prefs.cycleLen));
    const bestWakeMs = Math.min(deadMs, fallAsleepMs + bestCycles * prefs.cycleLen * 60000);

    // Highlight matching cycle in place, or replace the 6-cycle slot to keep a crisp 2x2 grid
    const existingIdx = opts.findIndex((o) => o.cycles === bestCycles);
    const smartOpt: WakeOption = {
      cycles: bestCycles,
      mins: bestCycles * prefs.cycleLen,
      wakeMs: bestWakeMs,
      tag: t.tagBefore(prefs.deadline),
      smart: true,
      label: `${t.cycleCount(bestCycles)} · ${fmtDur(bestCycles * prefs.cycleLen)}`
    };
    if (existingIdx >= 0) {
      opts[existingIdx] = smartOpt;
    } else {
      opts[0] = smartOpt;
    }
  }

  return opts;
}

// Exactly 4 nap options (2x2 grid)
export function computeNapOptions(nowMs: number, prefs: SleepPrefs, t: Strings): WakeOption[] {
  const napLatency = Math.min(prefs.latency, 10);
  const startMs = nowMs + napLatency * 60000;
  return [
    { cycles: 0, mins: 10, tag: t.tagMicro, optimal: false },
    { cycles: 0, mins: 20, tag: t.tagPower, optimal: true },
    { cycles: 0, mins: 30, tag: t.tagRefresh, optimal: false },
    { cycles: 1, mins: prefs.cycleLen, tag: t.tagFullNap, optimal: false }
  ].map((n) => ({
    ...n,
    wakeMs: startMs + n.mins * 60000,
    label: n.cycles === 1 ? `${t.cycleCount(1)} · ${fmtDur(n.mins)}` : t.napDuration(n.mins)
  }));
}

export function computeBedtimes(nowMs: number, wakeTime: string, prefs: SleepPrefs, t: Strings): BedtimeOption[] {
  const finalWakeMs = nextOccurrenceMs(nowMs, wakeTime, 30);
  // Shift first alarm earlier by backup span so cycle ends on alarm #1 and final backup lands right on wakeTime
  const backupSpanMins = Math.max(0, prefs.alarmCount - 1) * prefs.alarmGap;
  const firstAlarmMs = finalWakeMs - backupSpanMins * 60000;

  return [6, 5, 4, 3].map((cycles) => {
    const mins = cycles * prefs.cycleLen;
    const bedMs = firstAlarmMs - (mins + prefs.latency) * 60000;
    const diffMins = Math.round((bedMs - nowMs) / 60000);
    const passed = diffMins < -5;

    let relativeText = t.goNow;
    if (passed) relativeText = t.agoTime(fmtDur(-diffMins));
    else if (diffMins > 2) relativeText = t.inTime(fmtDur(diffMins));

    const tag = cycles === 5 ? t.tagOptimal : cycles === 6 ? t.tagFull : cycles === 4 ? t.tagBalanced : t.tagShort;
    return {
      cycles,
      mins,
      bedMs,
      wakeMs: firstAlarmMs,
      time: fmtHM(new Date(bedMs)),
      label: `${t.cycleCount(cycles)} · ${fmtDur(mins)}`,
      tag,
      optimal: cycles === 5,
      passed,
      relativeText
    };
  });
}

export interface GuardStatus {
  armedTonight: boolean;
  autoSetActive: boolean;
  autoTime: string;
  autoCycles: number;
  autoCount: number;
}

declare global {
  interface Window {
    __lunaNotifs?: (json: string) => void;
    __lunaTonePicked?: (title: string) => void;
    LunaAndroid?: {
      setAlarm: (hour: number, minute: number, message: string, skipUi: boolean) => boolean;
      setMultiAlarms?: (timestampsJson: string, label: string, cycles: number) => boolean;
      setKeepScreenOn: (on: boolean) => void;
      setNightstandActive?: (active: boolean, silenceNotifications: boolean, showNotifications: boolean) => void;
      setScreenBrightness?: (level: Float32Array[number] | number) => void;
      getNightstandPermissions?: () => string;
      openDndSettings?: () => void;
      openNotifAccessSettings?: () => void;
      getNightstandNotifications?: () => string;
      syncGuardConfig?: (json: string) => void;
      markAlarmSetTonight?: () => void;
      getGuardStatus?: () => string;
      cancelAutoAlarms?: () => void;
      testReminderNotification?: () => void;
      getAppVersion?: () => string;
      openExternalUrl?: (url: string) => void;
      pickAlarmTone?: () => void;
      getAlarmToneTitle?: () => string;
    };
  }
}

export function readNightstandPerms(): NightstandPerms | null {
  if (!window.LunaAndroid?.getNightstandPermissions) return null;
  try {
    return JSON.parse(window.LunaAndroid.getNightstandPermissions()) as NightstandPerms;
  } catch {
    return null;
  }
}

export const APK_DOWNLOAD_URL = 'https://github.com/jarno-de-coninck/luna/releases/latest/download/luna.apk';

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkApkUpdate(): Promise<{ current: string; latest: string; hasUpdate: boolean } | null> {
  if (!window.LunaAndroid?.getAppVersion) return null;
  const current = window.LunaAndroid.getAppVersion() || '1.0.0';
  try {
    const res = await fetch('https://api.github.com/repos/jarno-de-coninck/luna/releases/latest');
    if (!res.ok) return { current, latest: current, hasUpdate: false };
    const data = await res.json();
    const match = String(data.name || data.body || '').match(/(\d+\.\d+\.\d+)/);
    const latest = match ? match[1] : current;
    return { current, latest, hasUpdate: compareSemver(latest, current) > 0 };
  } catch {
    return { current, latest: current, hasUpdate: false };
  }
}

export function syncNativeGuard(prefs: SleepPrefs): void {
  if (!window.LunaAndroid?.syncGuardConfig) return;
  const [sh, sm] = (prefs.guardStartTime || '23:00').split(':').map(Number);
  window.LunaAndroid.syncGuardConfig(
    JSON.stringify({
      guardEnabled: prefs.guardEnabled,
      reminderEnabled: prefs.reminderEnabled,
      startHour: Number.isFinite(sh) ? sh : 23,
      startMin: Number.isFinite(sm) ? sm : 0,
      idleMins: prefs.guardIdleMins,
      latency: prefs.latency,
      cycleLen: prefs.cycleLen,
      deadlineOn: prefs.deadlineOn,
      deadline: prefs.deadline,
      alarmCount: prefs.alarmCount,
      alarmGap: prefs.alarmGap
    })
  );
}

export function readNativeGuardStatus(): GuardStatus | null {
  if (!window.LunaAndroid?.getGuardStatus) return null;
  try {
    return JSON.parse(window.LunaAndroid.getGuardStatus()) as GuardStatus;
  } catch {
    return null;
  }
}

export function isNativeAndroid(): boolean {
  return typeof window !== 'undefined' && typeof window.LunaAndroid?.setAlarm === 'function';
}

export function buildAlarmTimestamps(
  baseWakeMs: number,
  count = 1,
  gapMins = 3,
  maxWakeMs?: number
): number[] {
  const total = Math.max(1, Math.min(10, count));
  if (total === 1) return [maxWakeMs ? Math.min(baseWakeMs, maxWakeMs) : baseWakeMs];

  const desiredEnd = baseWakeMs + (total - 1) * gapMins * 60000;
  // If no deadline or full backup span already fits before deadline, keep exact spacing starting at cycle end
  if (!maxWakeMs || desiredEnd <= maxWakeMs) {
    return Array.from({ length: total }, (_, i) => baseWakeMs + i * gapMins * 60000);
  }

  // Otherwise cap the last alarm at maxWakeMs while keeping alarm #1 as close to cycle end as possible
  const startMs = Math.min(baseWakeMs, maxWakeMs - (total - 1) * 60000);
  const availSpan = Math.max(0, maxWakeMs - startMs);
  const seen = new Set<string>();
  const result: number[] = [];
  for (let i = 0; i < total; i++) {
    const ms = Math.round((startMs + (availSpan * i) / (total - 1)) / 60000) * 60000;
    const hm = fmtHM(new Date(ms));
    if (!seen.has(hm)) {
      seen.add(hm);
      result.push(ms);
    }
  }
  return result;
}

export function setClockAlarms(
  baseWakeMs: number,
  baseLabel: string,
  count = 1,
  gapMins = 3,
  maxWakeMs?: number,
  cycles = 5
): { times: string[]; native: boolean } {
  const timestamps = buildAlarmTimestamps(baseWakeMs, count, gapMins, maxWakeMs);
  const times = timestamps.map((ms) => fmtHM(new Date(ms)));
  navigator.clipboard?.writeText(times.join(', ')).catch(() => {});

  if (window.LunaAndroid?.setMultiAlarms) {
    const ok = window.LunaAndroid.setMultiAlarms(JSON.stringify(timestamps), baseLabel, cycles);
    if (ok) return { times, native: true };
  }

  if (!window.LunaAndroid?.setAlarm) {
    return { times, native: false };
  }

  const d = new Date(timestamps[0]);
  window.LunaAndroid.setAlarm(d.getHours(), d.getMinutes(), baseLabel, false);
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
