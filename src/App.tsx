import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, Bell, Calendar, Check, Clock, Coffee, Download, Globe, Moon, Settings, Volume2 } from 'lucide-react';
import {
  APK_DOWNLOAD_URL,
  type AlarmTone,
  type GuardStatus,
  type SleepPrefs,
  type SleepSession,
  checkApkUpdate,
  computeBedtimes,
  computeNapOptions,
  computeSleepOptions,
  downloadCalendarEvent,
  fmtDur,
  fmtHM,
  getDefaultPrefs,
  hapticTap,
  isNativeAndroid,
  nextOccurrenceMs,
  readNativeGuardStatus,
  resolveLang,
  setClockAlarms,
  syncNativeGuard
} from './lib/sleep';
import { LANG_NAMES, TRANSLATIONS, type LangSetting } from './lib/i18n';
import { soundEngine } from './lib/audio';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type Tab = 'sleep' | 'plan' | 'settings';
type SleepMode = 'sleep' | 'nap';

const QUICK_WAKE_TIMES = ['06:30', '07:00', '07:30', '08:00', '09:00'];

function loadPrefs(): SleepPrefs {
  const defaults = getDefaultPrefs();
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('luna_prefs') || '{}') };
  } catch {
    return defaults;
  }
}

function loadHistory(): SleepSession[] {
  try {
    return JSON.parse(localStorage.getItem('luna_history') || '[]');
  } catch {
    return [];
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('sleep');
  const [sleepMode, setSleepMode] = useState<SleepMode>('sleep');
  const [prefs, setPrefs] = useState<SleepPrefs>(loadPrefs);
  const [history, setHistory] = useState<SleepSession[]>(loadHistory);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedIdx, setSelectedIdx] = useState(2);
  const [planWake, setPlanWake] = useState(() => loadPrefs().deadline || '07:30');
  const [selectedBedCycles, setSelectedBedCycles] = useState<number>(5);

  const [armedTargetMs, setArmedTargetMs] = useState<number | null>(null);
  const [armedLabel, setArmedLabel] = useState('');
  const [armedCycleText, setArmedCycleText] = useState('');
  const [armedInfo, setArmedInfo] = useState('');
  const [isRinging, setIsRinging] = useState(false);
  const [ringSubtitle, setRingSubtitle] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [wakeLockStatus, setWakeLockStatus] = useState('');
  const [guardStatus, setGuardStatus] = useState<GuardStatus | null>(() => readNativeGuardStatus());
  const [apkUpdate, setApkUpdate] = useState<{ current: string; latest: string; hasUpdate: boolean } | null>(null);
  const [toast, setToast] = useState('');

  const t = TRANSLATIONS[resolveLang(prefs.lang)] || TRANSLATIONS.en;
  const nativeApp = isNativeAndroid();
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  };

  useEffect(() => {
    localStorage.setItem('luna_prefs', JSON.stringify(prefs));
    syncNativeGuard(prefs);
  }, [prefs]);

  useEffect(() => {
    localStorage.setItem('luna_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    checkApkUpdate().then((info) => {
      if (info) setApkUpdate(info);
    });
  }, []);

  const recordSession = (wakeMs: number, info: string, mins: number) => {
    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const entry: SleepSession = { date, wake: fmtHM(new Date(wakeMs)), info, mins };
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.date !== date);
      return [entry, ...filtered].slice(0, 14);
    });
  };

  const minuteBucket = Math.floor(nowMs / 60000) * 60000;

  // Always a clean 2x2 grid (4 cards) so everything fits on 1 phone screen with zero scrolling
  const wakeOptions = useMemo(
    () => (sleepMode === 'sleep' ? computeSleepOptions(minuteBucket, prefs, t) : computeNapOptions(minuteBucket, prefs, t)),
    [sleepMode, minuteBucket, prefs, t]
  );
  const smartOption = sleepMode === 'sleep' ? wakeOptions.find((o) => o.smart) : undefined;
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, wakeOptions.length - 1));
  const selectedOption = wakeOptions[safeSelectedIdx];

  const bedtimes = useMemo(() => computeBedtimes(minuteBucket, planWake, prefs, t), [minuteBucket, planWake, prefs, t]);
  const recommendedBedtime = useMemo(() => {
    const five = bedtimes.find((b) => b.cycles === 5 && !b.passed);
    if (five) return five;
    const upcoming = bedtimes.find((b) => !b.passed);
    return upcoming || bedtimes[bedtimes.length - 1];
  }, [bedtimes]);
  const activeBedtime = bedtimes.find((b) => b.cycles === selectedBedCycles) || recommendedBedtime;

  const acquireWakeLock = async () => {
    window.LunaAndroid?.setKeepScreenOn?.(true);
    if ('wakeLock' in navigator) {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLockStatus(t.wakeLockOn);
        sentinel.addEventListener('release', () => setWakeLockStatus(t.bgAudio));
        return;
      } catch {
        // Fall through
      }
    }
    setWakeLockStatus(window.LunaAndroid ? t.screenAwake : t.bgAudio);
  };

  const releaseWakeLock = () => {
    window.LunaAndroid?.setKeepScreenOn?.(false);
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setGuardStatus(readNativeGuardStatus());
        if (armedTargetMs && !isRinging) acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [armedTargetMs, isRinging]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (armedTargetMs && !isRinging && now >= armedTargetMs) {
        setIsRinging(true);
        setRingSubtitle(armedInfo || t.endOfCycle);
        setNoiseOn(false);
        soundEngine.startAlarm(prefs.tone, prefs.ramp);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [armedTargetMs, isRinging, armedInfo, prefs.tone, prefs.ramp, t.endOfCycle]);

  const switchSleepMode = (mode: SleepMode) => {
    setSleepMode(mode);
    setSelectedIdx(mode === 'nap' ? 1 : 2);
  };

  const startSleepMode = () => {
    if (!selectedOption) return;
    soundEngine.unlock();
    window.LunaAndroid?.markAlarmSetTonight?.();
    const hm = fmtHM(new Date(selectedOption.wakeMs));
    const cyc = selectedOption.cycles ? t.cycleCount(selectedOption.cycles) : t.modeNap;
    setArmedTargetMs(selectedOption.wakeMs);
    setArmedLabel(hm);
    setArmedCycleText(cyc);
    setArmedInfo(selectedOption.label);
    acquireWakeLock();
    soundEngine.startKeepAlive(hm, selectedOption.label);
  };

  const handleSetClockForSleep = () => {
    if (!selectedOption) return;
    hapticTap();
    const label = selectedOption.cycles ? `luna (${t.cycleCount(selectedOption.cycles)})` : `luna (${t.modeNap})`;
    const count = sleepMode === 'nap' ? 1 : prefs.alarmCount;
    const res = setClockAlarms(selectedOption.wakeMs, label, count, prefs.alarmGap);
    if (sleepMode === 'sleep') {
      recordSession(selectedOption.wakeMs, selectedOption.label, selectedOption.mins);
    }
    if (!res.native) {
      showToast(t.toastCopiedApk(res.times[0]));
    } else if (count > 1) {
      showToast(`${count} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    } else {
      showToast(t.toastOpeningClock(res.times[0]));
    }
  };

  const handleSetClockForPlan = () => {
    hapticTap();
    const wakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
    const res = setClockAlarms(
      wakeMs,
      `luna (${t.cycleCount(activeBedtime.cycles)})`,
      prefs.alarmCount,
      prefs.alarmGap
    );
    recordSession(wakeMs, activeBedtime.label, activeBedtime.mins);
    if (!res.native) {
      showToast(t.toastCopiedApk(res.times[0]));
    } else if (prefs.alarmCount > 1) {
      showToast(`${prefs.alarmCount} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    } else {
      showToast(t.toastOpeningClock(res.times[0]));
    }
  };

  const cancelSleepMode = () => {
    soundEngine.toggleBrownNoise(true);
    setNoiseOn(false);
    soundEngine.stopKeepAlive();
    releaseWakeLock();
    setArmedTargetMs(null);
  };

  const shiftArmed10 = () => {
    if (!armedTargetMs) return;
    const nextMs = armedTargetMs + 10 * 60000;
    const hm = fmtHM(new Date(nextMs));
    setArmedTargetMs(nextMs);
    setArmedLabel(hm);
    soundEngine.startKeepAlive(hm, armedInfo);
    showToast(t.toastShifted(hm));
  };

  const handleTestAlarm = () => {
    soundEngine.unlock();
    setIsRinging(true);
    setRingSubtitle(t.soundPreview);
    soundEngine.startAlarm(prefs.tone, false);
  };

  const handleSnooze = () => {
    soundEngine.stopAlarmTimers();
    setIsRinging(false);
    const nextMs = Date.now() + 9 * 60000;
    const hm = fmtHM(new Date(nextMs));
    setArmedTargetMs(nextMs);
    setArmedLabel(hm);
    setArmedCycleText(t.snooze9m);
    setArmedInfo(t.snooze9m);
    acquireWakeLock();
    soundEngine.startKeepAlive(hm, t.snooze9m);
    showToast(t.toastSnoozed);
  };

  const handleDismiss = () => {
    soundEngine.stopAlarmTimers();
    soundEngine.stopKeepAlive();
    releaseWakeLock();
    if (armedTargetMs && armedInfo) {
      const entry: SleepSession = {
        date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        wake: fmtHM(new Date()),
        info: armedInfo
      };
      setHistory((prev) => [entry, ...prev].slice(0, 14));
    }
    setIsRinging(false);
    setArmedTargetMs(null);
  };

  const nowText = fmtHM(new Date(nowMs));
  const fallAsleepText = fmtHM(new Date(minuteBucket + (sleepMode === 'nap' ? Math.min(prefs.latency, 10) : prefs.latency) * 60000));
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;
  const activeCount = sleepMode === 'nap' ? 1 : prefs.alarmCount;
  const selectedTimeStr = selectedOption ? fmtHM(new Date(selectedOption.wakeMs)) : '';
  const caffeineCutoffText = fmtHM(new Date(recommendedBedtime.bedMs - 8 * 3600000));
  const recentChart = history.slice(0, 7).reverse();
  const avgSleepMins = recentChart.length
    ? Math.round(recentChart.reduce((acc, s) => acc + (s.mins || 450), 0) / recentChart.length)
    : 0;

  const openApkDownload = () => {
    if (window.LunaAndroid?.openExternalUrl) {
      window.LunaAndroid.openExternalUrl(APK_DOWNLOAD_URL);
    } else {
      window.open(APK_DOWNLOAD_URL, '_blank');
    }
  };

  return (
    <div className="bg-luna flex min-h-dvh w-full justify-center">
      <div className="flex min-h-dvh w-full max-w-[440px] flex-col gap-3 px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-[calc(86px+env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-bold tracking-[0.18em] lowercase">
            <Moon className="h-4 w-4 text-[#c8a2e8]" />
            <span>luna</span>
          </div>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[11px] text-[#84899e] active:bg-white/10"
          >
            {prefs.alarmCount > 1 ? `${t.alarmsShort(prefs.alarmCount)} · ` : ''}
            {t.toSleepPill(prefs.latency)}
          </button>
        </header>

        {apkUpdate?.hasUpdate && (
          <button
            type="button"
            onClick={openApkDownload}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-[#dcc8f5]/45 bg-[#c8a2e8]/15 px-3.5 py-2 text-left text-xs text-white active:bg-[#c8a2e8]/25"
          >
            <span className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 text-[#e5d4f7]" />
              <span>
                Update available <strong>v{apkUpdate.latest}</strong>
              </span>
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">Download</span>
          </button>
        )}

        {tab === 'sleep' && (
          <main className="animate-tab flex flex-col gap-3">
            <div className="py-1.5 text-center">
              <div className="bg-gradient-to-b from-white to-[#cfd7f0] bg-clip-text text-[52px] font-semibold tracking-[-0.04em] tabular-nums leading-none text-transparent">
                {nowText}
              </div>
              <p className="mt-1.5 text-xs text-[#84899e]">
                {t.asleepAround(fallAsleepText)}
              </p>
            </div>

            {guardStatus?.autoSetActive && (
              <div className="flex items-center justify-between gap-2 rounded-[14px] border border-emerald-300/30 bg-emerald-300/10 px-3.5 py-2 text-xs">
                <span className="text-emerald-200">
                  Auto-alarm active: <strong>{guardStatus.autoTime}</strong> ({guardStatus.autoCycles} cycles)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    window.LunaAndroid?.cancelAutoAlarms?.();
                    setGuardStatus(readNativeGuardStatus());
                    showToast('Auto-alarm cancelled');
                  }}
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
                      onChange={(e) => {
                        const val = e.target.value || '07:30';
                        setPrefs((p) => ({ ...p, deadline: val }));
                        setPlanWake(val);
                      }}
                      className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2 py-1 text-[14px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.deadlineOn}
                      onClick={() => {
                        const next = !prefs.deadlineOn;
                        setPrefs((p) => ({ ...p, deadlineOn: next }));
                        if (next) {
                          const nextOpts = computeSleepOptions(minuteBucket, { ...prefs, deadlineOn: true }, t);
                          const smartIdx = nextOpts.findIndex((o) => o.smart);
                          if (smartIdx >= 0) setSelectedIdx(smartIdx);
                        } else {
                          setSelectedIdx(2);
                        }
                      }}
                      className={`relative h-6 w-[42px] shrink-0 rounded-full border transition ${
                        prefs.deadlineOn
                          ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/55'
                          : 'border-white/10 bg-white/12'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                          prefs.deadlineOn ? 'translate-x-[18px]' : ''
                        }`}
                      />
                    </button>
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
                  <button
                    type="button"
                    onClick={() => switchSleepMode('sleep')}
                    className={`rounded-full px-2.5 py-0.5 transition ${
                      sleepMode === 'sleep' ? 'bg-[#c8a2e8]/25 text-white' : 'text-[#84899e]'
                    }`}
                  >
                    {t.modeSleep}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSleepMode('nap')}
                    className={`rounded-full px-2.5 py-0.5 transition ${
                      sleepMode === 'nap' ? 'bg-[#c8a2e8]/25 text-white' : 'text-[#84899e]'
                    }`}
                  >
                    {t.modeNap}
                  </button>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {wakeOptions.map((opt, idx) => {
                  const active = idx === safeSelectedIdx;
                  return (
                    <button
                      key={`${sleepMode}-${idx}-${opt.tag}`}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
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
                  onClick={handleSetClockForSleep}
                  className="flex w-full items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
                >
                  <AlarmClock className="h-4 w-4" />
                  <span>
                    {activeCount > 1
                      ? t.setAlarmMulti(activeCount, selectedTimeStr)
                      : t.setAlarmSingle(selectedTimeStr)}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startSleepMode}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    {t.nightstandMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedOption) return;
                      const hm = downloadCalendarEvent(selectedOption.wakeMs, `luna (${selectedOption.label})`, 'wake');
                      showToast(t.toastSavedCal(hm));
                    }}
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
                  onClick={startSleepMode}
                  className="flex w-full items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
                >
                  <Moon className="h-4 w-4" />
                  <span>{t.armNightstand(selectedTimeStr)}</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSetClockForSleep}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <AlarmClock className="h-3.5 w-3.5" />
                    {t.setInClock}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedOption) return;
                      const hm = downloadCalendarEvent(selectedOption.wakeMs, `luna (${selectedOption.label})`, 'wake');
                      showToast(t.toastSavedCal(hm));
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {t.calendarAlert}
                  </button>
                </div>
              </>
            )}
          </main>
        )}

        {tab === 'plan' && (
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
                  onChange={(e) => setPlanWake(e.target.value || '07:30')}
                  className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1.5 text-[16px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_WAKE_TIMES.map((timeVal) => (
                  <button
                    key={timeVal}
                    type="button"
                    onClick={() => setPlanWake(timeVal)}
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
                  {recommendedBedtime.cycles === 5 ? t.optimalBedtime : t.nextBestBedtime}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {recommendedBedtime.relativeText}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-[38px] font-semibold tracking-[-0.03em] tabular-nums leading-none text-white">
                  {recommendedBedtime.time}
                </span>
                <span className="text-xs text-[#cfd4e6]">
                  {t.forDurationCycles(fmtDur(recommendedBedtime.mins), recommendedBedtime.cycles)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#9ea3b8]">
                {t.bedtimeHint(recommendedBedtime.time, planWake)}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] text-[#dce6ff]">
                <Coffee className="h-3 w-3 text-[#c8a2e8]" />
                <span>{t.lastCaffeine(caffeineCutoffText)}</span>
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
                      onClick={() => setSelectedBedCycles(b.cycles)}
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

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSetClockForPlan}
                className="flex items-center justify-center gap-1.5 rounded-[14px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/26 to-[#947cd4]/32 py-3 text-xs font-semibold text-white active:scale-[0.98]"
              >
                <AlarmClock className="h-3.5 w-3.5" />
                {prefs.alarmCount > 1
                  ? t.setWakeAlarmMulti(prefs.alarmCount, planWake)
                  : t.setWakeAlarmSingle(planWake)}
              </button>
              <button
                type="button"
                onClick={() => {
                  const hm = downloadCalendarEvent(
                    activeBedtime.bedMs,
                    `luna (${t.cycleCount(activeBedtime.cycles)} · ${planWake})`,
                    'bedtime'
                  );
                  showToast(t.toastSavedReminder(hm));
                }}
                className="flex items-center justify-center gap-1.5 rounded-[14px] border border-white/10 bg-white/[0.055] py-3 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
              >
                <Bell className="h-3.5 w-3.5" />
                {t.remindAt(activeBedtime.time)}
              </button>
            </div>
          </main>
        )}

        {tab === 'settings' && (
          <main className="animate-tab flex flex-col gap-3">
            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  <Globe className="h-4 w-4 text-[#c8a2e8]" />
                  <span>{t.language}</span>
                </div>
                <select
                  value={prefs.lang}
                  onChange={(e) => setPrefs((p) => ({ ...p, lang: e.target.value as LangSetting }))}
                  className="rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-1.5 text-[13px] text-white outline-none"
                >
                  {(Object.keys(LANG_NAMES) as LangSetting[]).map((code) => (
                    <option key={code} value={code}>
                      {LANG_NAMES[code]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  Auto-Guard &amp; Notifications
                </span>
                <span className="text-[11px] font-medium text-[#c8a2e8]">
                  {prefs.guardEnabled ? `After ${prefs.guardStartHour}:00` : 'Off'}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-b border-white/[0.06] pb-3 text-[13px]">
                <div>
                  <div>Auto-set if forgotten</div>
                  <div className="text-[11px] text-[#84899e]">
                    On charger + screen off after {prefs.guardStartHour}:00
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.guardEnabled}
                  onClick={() => setPrefs((p) => ({ ...p, guardEnabled: !p.guardEnabled }))}
                  className={`relative h-6 w-[42px] shrink-0 rounded-full border transition ${
                    prefs.guardEnabled ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/55' : 'border-white/10 bg-white/12'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                      prefs.guardEnabled ? 'translate-x-[18px]' : ''
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
                <div>
                  <div>Bedtime reminder notification</div>
                  <div className="text-[11px] text-[#84899e]">Ping at {prefs.guardStartHour}:00 if no alarm set</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.reminderEnabled}
                  onClick={() => setPrefs((p) => ({ ...p, reminderEnabled: !p.reminderEnabled }))}
                  className={`relative h-6 w-[42px] shrink-0 rounded-full border transition ${
                    prefs.reminderEnabled ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/55' : 'border-white/10 bg-white/12'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                      prefs.reminderEnabled ? 'translate-x-[18px]' : ''
                    }`}
                  />
                </button>
              </div>

              {prefs.guardEnabled && (
                <>
                  <div className="mt-3 flex flex-col gap-2">
                    <span className="text-xs text-[#84899e]">Start checking after</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[20, 21, 22, 23].map((hr) => (
                        <button
                          key={hr}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, guardStartHour: hr }))}
                          className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                            prefs.guardStartHour === hr
                              ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                              : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                          }`}
                        >
                          {hr}:00
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    <span className="text-xs text-[#84899e]">Screen-off wait before auto-alarm</span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[
                        { m: 30, l: '30m' },
                        { m: 60, l: '1h' },
                        { m: 120, l: '2h' },
                        { m: 180, l: '3h' },
                        { m: 240, l: '4h' }
                      ].map(({ m, l }) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, guardIdleMins: m }))}
                          className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                            prefs.guardIdleMins === m
                              ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                              : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#84899e]">
                      Cycles still count from when your screen first turned off on the charger.
                    </p>
                  </div>
                </>
              )}

              {nativeApp && (
                <button
                  type="button"
                  onClick={() => {
                    window.LunaAndroid?.testReminderNotification?.();
                    showToast('Sent test notification');
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Test Notification
                </button>
              )}
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  {t.heavySleeper}
                </span>
                <span className="text-[11px] font-medium text-[#c8a2e8]">
                  {prefs.alarmCount === 1
                    ? t.singleAlarm
                    : t.multiAlarmSummary(prefs.alarmCount, prefs.alarmGap)}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                <span className="text-xs text-[#84899e]">{t.alarmsToSet}</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 5, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, alarmCount: n }))}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        prefs.alarmCount === n
                          ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                          : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                      }`}
                    >
                      {n}x
                    </button>
                  ))}
                </div>
              </div>

              {prefs.alarmCount > 1 && (
                <>
                  <div className="mt-3 flex flex-col gap-2">
                    <span className="text-xs text-[#84899e]">{t.spacing}</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[2, 3, 5, 10].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, alarmGap: g }))}
                          className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                            prefs.alarmGap === g
                              ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                              : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                          }`}
                        >
                          {t.minShort(g)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] text-[#9ea3b8]">
                    {t.preview}:{' '}
                    <span className="tabular-nums text-slate-200">
                      {Array.from({ length: prefs.alarmCount }, (_, i) => {
                        const d = new Date();
                        d.setHours(7, 30 + i * prefs.alarmGap, 0, 0);
                        return fmtHM(d);
                      }).join(', ')}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                {t.sleepSettings}
              </div>

              <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3">
                <div className="flex justify-between text-[13px]">
                  <span>{t.fallAsleepTime}</span>
                  <strong>{t.minShort(prefs.latency)}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  value={prefs.latency}
                  onChange={(e) => setPrefs((p) => ({ ...p, latency: Number(e.target.value) }))}
                  className="w-full accent-[#c8a2e8]"
                />
              </div>

              <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3">
                <div className="flex justify-between text-[13px]">
                  <span>{t.cycleLength}</span>
                  <strong>{t.minShort(prefs.cycleLen)}</strong>
                </div>
                <input
                  type="range"
                  min={80}
                  max={105}
                  value={prefs.cycleLen}
                  onChange={(e) => setPrefs((p) => ({ ...p, cycleLen: Number(e.target.value) }))}
                  className="w-full accent-[#c8a2e8]"
                />
              </div>

              <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3">
                <span className="text-[13px]">{t.alarmTone}</span>
                <select
                  value={prefs.tone}
                  onChange={(e) => setPrefs((p) => ({ ...p, tone: e.target.value as AlarmTone }))}
                  className="w-full rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-2 text-[13px] text-white outline-none"
                >
                  <option value="chimes">{t.toneChimes}</option>
                  <option value="pulse">{t.tonePulse}</option>
                  <option value="radar">{t.toneRadar}</option>
                </select>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
                <span>{t.gradualFade}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.ramp}
                  onClick={() => setPrefs((p) => ({ ...p, ramp: !p.ramp }))}
                  className={`relative h-6 w-[42px] rounded-full border transition ${
                    prefs.ramp ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/55' : 'border-white/10 bg-white/12'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                      prefs.ramp ? 'translate-x-[18px]' : ''
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  onClick={handleTestAlarm}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {t.testSound}
                </button>
              </div>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                    {t.history}
                  </span>
                  {avgSleepMins > 0 && (
                    <span className="ml-2 text-[11px] text-[#c8a2e8]">avg {fmtDur(avgSleepMins)}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#f3f4f8]"
                >
                  {t.clear}
                </button>
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-[#84899e]">{t.noHistory}</div>
              ) : (
                <>
                  <div className="mb-3 flex h-20 items-end gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 pt-3 pb-2">
                    {recentChart.map((s, i) => {
                      const pct = Math.min(100, Math.max(18, Math.round(((s.mins || 450) / 540) * 100)));
                      return (
                        <div key={i} className="flex flex-1 flex-col items-center gap-1">
                          <div className="flex h-11 w-full items-end justify-center">
                            <div
                              className="w-full max-w-[22px] rounded-t-md bg-gradient-to-t from-[#947cd4]/60 to-[#dcc8f5]/85"
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[9px] text-[#84899e]">{s.date.split(' ')[1] || s.date}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {history.map((h, i) => (
                      <div key={i} className="flex justify-between py-2 text-xs text-[#84899e]">
                        <span>
                          {h.date} &middot; {h.info}
                        </span>
                        <strong className="text-[#f3f4f8]">{h.wake}</strong>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {apkUpdate && (
              <div className="flex items-center justify-between rounded-[16px] border border-white/10 bg-[#14151e]/60 px-3.5 py-2.5 text-xs text-[#84899e]">
                <span>luna APK v{apkUpdate.current}</span>
                {apkUpdate.hasUpdate ? (
                  <button
                    type="button"
                    onClick={openApkDownload}
                    className="rounded-lg border border-[#dcc8f5]/50 bg-[#c8a2e8]/20 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Update to v{apkUpdate.latest}
                  </button>
                ) : (
                  <span className="text-emerald-300/80">Up to date</span>
                )}
              </div>
            )}
          </main>
        )}
      </div>

      <nav className="fixed bottom-[calc(10px+env(safe-area-inset-bottom))] left-1/2 z-20 grid w-[calc(100%-32px)] max-w-[408px] -translate-x-1/2 grid-cols-3 gap-1 rounded-[18px] border border-white/12 bg-[#0f1018]/90 p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.6)] backdrop-blur-xl">
        {[
          { id: 'sleep' as const, label: t.navSleep, Icon: Moon },
          { id: 'plan' as const, label: t.navBedtime, Icon: Clock },
          { id: 'settings' as const, label: t.navSettings, Icon: Settings }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-1 rounded-[13px] py-2 text-[11px] font-semibold transition ${
              tab === id ? 'bg-white/10 text-white' : 'text-[#84899e]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      {armedTargetMs !== null && !isRinging && (
        <NightstandView
          t={t}
          nowText={nowText}
          alarmText={armedLabel}
          cycleText={armedCycleText}
          remainingMins={remainingMins}
          wakeLockStatus={wakeLockStatus || t.bgAudio}
          noiseOn={noiseOn}
          onToggleNoise={() => setNoiseOn(soundEngine.toggleBrownNoise())}
          onShift10={shiftArmed10}
          onCancel={cancelSleepMode}
        />
      )}

      {isRinging && (
        <RingingOverlay
          t={t}
          nowText={nowText}
          subtitle={ringSubtitle}
          onSnooze={handleSnooze}
          onDismiss={handleDismiss}
        />
      )}

      {toast && (
        <div className="fixed top-[calc(14px+env(safe-area-inset-top))] left-1/2 z-[70] -translate-x-1/2 whitespace-nowrap rounded-xl border border-[#c8a2e8]/45 bg-[#12131c]/95 px-3.5 py-2 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
