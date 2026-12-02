import { detectLang, type Lang, type LangSetting, type Strings } from './i18n';

export type AlarmTone = 'chimes' | 'pulse' | 'radar';
export type OledStyle = 'soft' | 'dim' | 'red' | 'blackout';
export type DismissChallenge = 'hold' | 'math';

export interface NightstandPerms {
  dnd: boolean;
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
  dismissChallenge: DismissChallenge;
  scheduleOn: boolean;
  weekdayWake: string;
  weekendWake: string;
  guardEnabled: boolean;
  reminderEnabled: boolean;
  guardStartTime: string;
  guardIdleMins: number;
  nightSilenceNotifs: boolean;
  nightOledStyle: OledStyle;
  autoUpdate: boolean;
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

export interface WakeRecord {
  night: string;
  plannedMs: number;
  dismissedMs: number;
  snoozes: number;
}

export interface GuardStatus {
  armedTonight: boolean;
  autoSetActive: boolean;
  autoTime: string;
  autoCycles: number;
  autoCount: number;
}

export const APK_DOWNLOAD_URL = 'https://github.com/jarno-de-coninck/luna/releases/latest/download/luna.apk';

declare global {
  interface Window {
    __lunaTonePicked?: (title: string) => void;
    __lunaUpdateProgress?: (percent: number, status: string) => void;
    LunaAndroid?: {
      setMultiAlarms?: (timestampsJson: string, label: string, cycles: number) => boolean;
      setKeepScreenOn: (on: boolean) => void;
      setNightstandActive?: (active: boolean, silenceNotifications: boolean) => void;
      setScreenBrightness?: (level: number) => void;
      getNightstandPermissions?: () => string;
      openDndSettings?: () => void;
      syncGuardConfig?: (json: string) => void;
      markAlarmSetTonight?: () => void;
      getGuardStatus?: () => string;
      cancelAutoAlarms?: () => void;
      testReminderNotification?: () => void;
      testNativeAlarm?: () => void;
      getAppVersion?: () => string;
      openExternalUrl?: (url: string) => void;
      canInstallUpdates?: () => boolean;
      installApkUpdate?: (url: string) => void;
      isAlarmRinging?: () => boolean;
      stopRingingAlarm?: () => void;
      canUseFullScreenAlarm?: () => boolean;
      openFullScreenAlarmSettings?: () => void;
      isIgnoringBatteryOptimizations?: () => boolean;
      requestIgnoreBatteryOptimizations?: () => void;
      getAlarmVolumePercent?: () => number;
      raiseAlarmVolume?: () => void;
      saveWebState?: (json: string) => void;
      loadWebState?: () => string;
      getWakeHistory?: () => string;
      pickAlarmTone?: () => void;
      getAlarmToneTitle?: () => string;
    };
  }
}

export function resolveLang(setting: LangSetting): Lang {
  return setting === 'auto' ? detectLang() : setting;
}

export function hapticTap(): void {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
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
    dismissChallenge: 'hold',
    scheduleOn: false,
    weekdayWake: '07:00',
    weekendWake: '09:30',
    guardEnabled: true,
    reminderEnabled: true,
    guardStartTime: '23:00',
    guardIdleMins: 60,
    nightSilenceNotifs: true,
    nightOledStyle: 'dim',
    autoUpdate: true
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

export function computeBedtimes(nowMs: number, wakeTime: string, prefs: SleepPrefs, t: Strings): BedtimeOption[] {
  const finalWakeMs = nextOccurrenceMs(nowMs, wakeTime, 30);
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

export function readNightstandPerms(): NightstandPerms | null {
  if (typeof window === 'undefined' || !window.LunaAndroid?.getNightstandPermissions) return null;
  try {
    return JSON.parse(window.LunaAndroid.getNightstandPermissions()) as NightstandPerms;
  } catch {
    return null;
  }
}

export function readWakeHistory(): WakeRecord[] {
  if (typeof window === 'undefined' || !window.LunaAndroid?.getWakeHistory) return [];
  try {
    const parsed = JSON.parse(window.LunaAndroid.getWakeHistory());
    return Array.isArray(parsed) ? (parsed as WakeRecord[]) : [];
  } catch {
    return [];
  }
}

export function mirrorWebState(prefs: SleepPrefs, history: SleepSession[]): void {
  if (typeof window === 'undefined' || !window.LunaAndroid?.saveWebState) return;
  try {
    window.LunaAndroid.saveWebState(JSON.stringify({ prefs, history }));
  } catch {
    // Ignore
  }
}

export function restoreNativeWebState(): { prefs?: Partial<SleepPrefs>; history?: SleepSession[] } | null {
  if (typeof window === 'undefined' || !window.LunaAndroid?.loadWebState) return null;
  try {
    const raw = window.LunaAndroid.loadWebState();
    if (!raw) return null;
    return JSON.parse(raw) as { prefs?: Partial<SleepPrefs>; history?: SleepSession[] };
  } catch {
    return null;
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkApkUpdate(): Promise<{ current: string; latest: string; hasUpdate: boolean } | null> {
  if (typeof window === 'undefined' || !window.LunaAndroid?.getAppVersion) return null;
  const current = window.LunaAndroid.getAppVersion() || '1.0.0';
  try {
    const res = await fetch('https://api.github.com/repos/jarno-de-coninck/luna/releases/latest');
    if (!res.ok) return { current, latest: current, hasUpdate: false };
    const data = await res.json();
    const match = String(data.name || data.tag_name || data.body || '').match(/(\d+\.\d+\.\d+)/);
    const latest = match ? match[1] : current;
    return { current, latest, hasUpdate: compareSemver(latest, current) > 0 };
  } catch {
    return { current, latest: current, hasUpdate: false };
  }
}

export function syncNativeGuard(prefs: SleepPrefs): void {
  if (typeof window === 'undefined' || !window.LunaAndroid?.syncGuardConfig) return;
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
      alarmGap: prefs.alarmGap,
      ramp: prefs.ramp,
      dismissChallenge: prefs.dismissChallenge,
      scheduleOn: prefs.scheduleOn,
      weekdayWake: prefs.weekdayWake,
      weekendWake: prefs.weekendWake
    })
  );
}

export function readNativeGuardStatus(): GuardStatus | null {
  if (typeof window === 'undefined' || !window.LunaAndroid?.getGuardStatus) return null;
  try {
    return JSON.parse(window.LunaAndroid.getGuardStatus()) as GuardStatus;
  } catch {
    return null;
  }
}

export function isNativeAndroid(): boolean {
  return typeof window !== 'undefined' && typeof window.LunaAndroid?.setMultiAlarms === 'function';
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
  if (!maxWakeMs || desiredEnd <= maxWakeMs) {
    return Array.from({ length: total }, (_, i) => baseWakeMs + i * gapMins * 60000);
  }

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

  if (typeof window !== 'undefined' && window.LunaAndroid?.setMultiAlarms) {
    const ok = window.LunaAndroid.setMultiAlarms(JSON.stringify(timestamps), baseLabel, cycles);
    if (ok) return { times, native: true };
  }

  return { times, native: false };
}
