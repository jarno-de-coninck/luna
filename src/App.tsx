import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, Bell, Calendar, Check, Clock, Moon, Settings, Volume2 } from 'lucide-react';
import {
  DEFAULT_PREFS,
  type AlarmTone,
  type SleepPrefs,
  type SleepSession,
  computeBedtimes,
  computeWakeOptions,
  downloadCalendarEvent,
  fmtDur,
  fmtHM,
  isNativeAndroid,
  nextOccurrenceMs,
  setClockAlarms
} from './lib/sleep';
import { soundEngine } from './lib/audio';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type Tab = 'sleep' | 'plan' | 'settings';

const QUICK_WAKE_TIMES = ['06:30', '07:00', '07:30', '08:00', '09:00'];

function loadPrefs(): SleepPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('luna_prefs') || '{}') };
  } catch {
    return DEFAULT_PREFS;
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
  const [prefs, setPrefs] = useState<SleepPrefs>(loadPrefs);
  const [history, setHistory] = useState<SleepSession[]>(loadHistory);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedIdx, setSelectedIdx] = useState(() => (loadPrefs().deadlineOn ? 0 : 2));
  const [planWake, setPlanWake] = useState(() => loadPrefs().deadline || '07:30');
  const [selectedBedCycles, setSelectedBedCycles] = useState<number>(5);

  const [armedTargetMs, setArmedTargetMs] = useState<number | null>(null);
  const [armedLabel, setArmedLabel] = useState('');
  const [armedCycleText, setArmedCycleText] = useState('');
  const [armedInfo, setArmedInfo] = useState('');
  const [isRinging, setIsRinging] = useState(false);
  const [ringSubtitle, setRingSubtitle] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [wakeLockStatus, setWakeLockStatus] = useState('Background audio');
  const [toast, setToast] = useState('');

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
  }, [prefs]);

  useEffect(() => {
    localStorage.setItem('luna_history', JSON.stringify(history));
  }, [history]);

  const minuteBucket = Math.floor(nowMs / 60000) * 60000;
  const wakeOptions = useMemo(() => computeWakeOptions(minuteBucket, prefs), [minuteBucket, prefs]);
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, wakeOptions.length - 1));
  const selectedOption = wakeOptions[safeSelectedIdx];

  const bedtimes = useMemo(() => computeBedtimes(minuteBucket, planWake, prefs), [minuteBucket, planWake, prefs]);

  // Best upcoming bedtime recommendation (prefers 5 cycles, otherwise highest upcoming cycle)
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
        setWakeLockStatus('Wake lock on');
        sentinel.addEventListener('release', () => {
          setWakeLockStatus('Background audio');
        });
        return;
      } catch {
        // Fall through
      }
    }
    setWakeLockStatus(window.LunaAndroid ? 'Screen awake' : 'Background audio');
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
      if (document.visibilityState === 'visible' && armedTargetMs && !isRinging) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [armedTargetMs, isRinging]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (armedTargetMs && !isRinging && t >= armedTargetMs) {
        setIsRinging(true);
        setRingSubtitle(armedInfo || 'End of cycle');
        setNoiseOn(false);
        soundEngine.startAlarm(prefs.tone, prefs.ramp);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [armedTargetMs, isRinging, armedInfo, prefs.tone, prefs.ramp]);

  const startSleepMode = () => {
    if (!selectedOption) return;
    soundEngine.unlock();
    const hm = fmtHM(new Date(selectedOption.wakeMs));
    const cyc = selectedOption.cycles ? `${selectedOption.cycles} cycles` : 'Power nap';
    setArmedTargetMs(selectedOption.wakeMs);
    setArmedLabel(hm);
    setArmedCycleText(cyc);
    setArmedInfo(selectedOption.label);
    acquireWakeLock();
    soundEngine.startKeepAlive(hm, selectedOption.label);
  };

  const handleSetClockForSleep = () => {
    if (!selectedOption) return;
    const label = selectedOption.cycles ? `luna (${selectedOption.cycles} cycles)` : 'luna nap';
    const res = setClockAlarms(
      selectedOption.wakeMs,
      label,
      prefs.alarmCount,
      prefs.alarmGap,
      (cur, tot, hm) => {
        showToast(tot > 1 ? `Set alarm ${cur}/${tot} (${hm})` : `Opening Clock for ${hm}`);
      }
    );
    if (!res.native) {
      showToast(`Copied ${res.times[0]} · Use APK for Clock`);
    } else if (prefs.alarmCount > 1) {
      showToast(`Setting ${prefs.alarmCount} alarms from ${res.times[0]}...`);
    }
  };

  const handleSetClockForPlan = () => {
    const wakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
    const res = setClockAlarms(
      wakeMs,
      `luna wake (${activeBedtime.cycles} cycles)`,
      prefs.alarmCount,
      prefs.alarmGap,
      (cur, tot, hm) => {
        showToast(tot > 1 ? `Set alarm ${cur}/${tot} (${hm})` : `Opening Clock for ${hm}`);
      }
    );
    if (!res.native) {
      showToast(`Copied ${res.times[0]} · Use APK for Clock`);
    } else if (prefs.alarmCount > 1) {
      showToast(`Setting ${prefs.alarmCount} alarms from ${res.times[0]}...`);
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
    showToast(`Shifted to ${hm}`);
  };

  const handleTestAlarm = () => {
    soundEngine.unlock();
    setIsRinging(true);
    setRingSubtitle('Sound preview');
    soundEngine.startAlarm(prefs.tone, false);
  };

  const handleSnooze = () => {
    soundEngine.stopAlarmTimers();
    setIsRinging(false);
    const nextMs = Date.now() + 9 * 60000;
    const hm = fmtHM(new Date(nextMs));
    setArmedTargetMs(nextMs);
    setArmedLabel(hm);
    setArmedCycleText('Snoozed');
    setArmedInfo('Snoozed 9m');
    acquireWakeLock();
    soundEngine.startKeepAlive(hm, 'Snoozed');
    showToast('Snoozed 9m');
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
  const fallAsleepText = fmtHM(new Date(minuteBucket + prefs.latency * 60000));
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;

  return (
    <div className="bg-luna flex min-h-dvh w-full justify-center">
      <div className="flex min-h-dvh w-full max-w-[440px] flex-col gap-3.5 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(92px+env(safe-area-inset-bottom))]">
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
            {prefs.alarmCount > 1 ? `${prefs.alarmCount} alarms · ` : ''}+{prefs.latency}m onset
          </button>
        </header>

        {tab === 'sleep' && (
          <main className="flex flex-col gap-3.5">
            <div className="py-2.5 text-center">
              <div className="bg-gradient-to-b from-white to-[#cfd7f0] bg-clip-text text-[58px] font-semibold tracking-[-0.04em] tabular-nums leading-none text-transparent">
                {nowText}
              </div>
              <p className="mt-2 text-xs text-[#84899e]">
                Sleeping now &middot; asleep around <span className="text-slate-200">{fallAsleepText}</span>
              </p>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold">Latest wake-up</div>
                  <div className="text-[11px] text-[#84899e]">
                    {prefs.deadlineOn && wakeOptions[0]?.smart
                      ? `Best cycle ends at ${fmtHM(new Date(wakeOptions[0].wakeMs))} (${wakeOptions[0].cycles} cycles)`
                      : 'Auto-pick best cycle before cutoff'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={prefs.deadline}
                    onChange={(e) => {
                      const val = e.target.value || '07:30';
                      setPrefs((p) => ({ ...p, deadline: val }));
                      setPlanWake(val);
                    }}
                    className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1.5 text-[15px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.deadlineOn}
                    onClick={() => {
                      const next = !prefs.deadlineOn;
                      setPrefs((p) => ({ ...p, deadlineOn: next }));
                      setSelectedIdx(next ? 0 : 2);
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

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  Wake Times
                </span>
                <span className="text-[11px] text-[#84899e]">{prefs.cycleLen}m cycles</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {wakeOptions.map((opt, idx) => {
                  const active = idx === safeSelectedIdx;
                  return (
                    <button
                      key={`${opt.cycles}-${opt.tag}`}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`relative flex flex-col items-start gap-0.5 rounded-[14px] border p-3 text-left transition active:scale-[0.97] ${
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
                      <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">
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
                    {prefs.alarmCount > 1 ? `Set ${prefs.alarmCount} Clock Alarms` : 'Set Clock Alarm'}{' '}
                    {selectedOption ? `· ${fmtHM(new Date(selectedOption.wakeMs))}` : ''}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={startSleepMode}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Nightstand Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedOption) return;
                      const hm = downloadCalendarEvent(selectedOption.wakeMs, `Wake up (${selectedOption.label})`, 'wake');
                      showToast(`Saved ${hm} calendar alert`);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Calendar Alert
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
                  <span>
                    Arm Nightstand {selectedOption ? `· ${fmtHM(new Date(selectedOption.wakeMs))}` : ''}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSetClockForSleep}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <AlarmClock className="h-3.5 w-3.5" />
                    Set in Clock
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedOption) return;
                      const hm = downloadCalendarEvent(selectedOption.wakeMs, `Wake up (${selectedOption.label})`, 'wake');
                      showToast(`Saved ${hm} calendar alert`);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Calendar Alert
                  </button>
                </div>
              </>
            )}
          </main>
        )}

        {tab === 'plan' && (
          <main className="flex flex-col gap-3.5">
            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">I want to wake up at</div>
                  <div className="text-[11px] text-[#84899e]">Includes +{prefs.latency}m to fall asleep</div>
                </div>
                <input
                  type="time"
                  value={planWake}
                  onChange={(e) => setPlanWake(e.target.value || '07:30')}
                  className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1.5 text-[16px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {QUICK_WAKE_TIMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPlanWake(t)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      planWake === t
                        ? 'border-[#dcc8f5]/70 bg-[#c8a2e8]/22 text-white'
                        : 'border-white/10 bg-white/[0.04] text-[#84899e] active:bg-white/10'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Best bedtime recommendation banner */}
            <div className="rounded-[18px] border border-[#dcc8f5]/45 bg-gradient-to-br from-[#c8a2e8]/18 via-[#181926]/80 to-[#14151e]/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.36)] backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#e5d4f7]">
                  {recommendedBedtime.cycles === 5 ? 'Optimal Bedtime' : 'Best Next Bedtime'}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {recommendedBedtime.relativeText}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <span className="text-[42px] font-semibold tracking-[-0.03em] tabular-nums leading-none text-white">
                  {recommendedBedtime.time}
                </span>
                <span className="text-xs text-[#cfd4e6]">
                  for {fmtDur(recommendedBedtime.mins)} ({recommendedBedtime.cycles} cycles)
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#9ea3b8]">
                Get in bed at {recommendedBedtime.time} so you finish cycle {recommendedBedtime.cycles} right at {planWake}.
              </p>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  All Bedtime Windows
                </span>
                <span className="text-[11px] text-[#84899e]">Wake {planWake}</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {bedtimes.map((b) => {
                  const selected = b.cycles === activeBedtime.cycles;
                  return (
                    <button
                      key={b.cycles}
                      type="button"
                      onClick={() => setSelectedBedCycles(b.cycles)}
                      className={`relative flex flex-col items-start gap-0.5 rounded-[14px] border p-3 text-left transition active:scale-[0.97] ${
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
                      <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">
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
                {prefs.alarmCount > 1 ? `Set ${prefs.alarmCount} Alarms (${planWake})` : `Set ${planWake} Alarm`}
              </button>
              <button
                type="button"
                onClick={() => {
                  const hm = downloadCalendarEvent(
                    activeBedtime.bedMs,
                    `Time for bed (${activeBedtime.cycles} cycles for ${planWake})`,
                    'bedtime'
                  );
                  showToast(`Saved ${hm} bedtime reminder`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-[14px] border border-white/10 bg-white/[0.055] py-3 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
              >
                <Bell className="h-3.5 w-3.5" />
                Remind at {activeBedtime.time}
              </button>
            </div>
          </main>
        )}

        {tab === 'settings' && (
          <main className="flex flex-col gap-3.5">
            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  Heavy Sleeper Alarms
                </span>
                <span className="text-[11px] text-[#c8a2e8] font-medium">
                  {prefs.alarmCount === 1 ? 'Single alarm' : `${prefs.alarmCount} alarms · every ${prefs.alarmGap}m`}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                <span className="text-xs text-[#84899e]">Alarms to set in Clock</span>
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
                    <span className="text-xs text-[#84899e]">Spacing between alarms</span>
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
                          {g} min
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11px] text-[#9ea3b8]">
                    Preview:{' '}
                    <span className="text-slate-200 tabular-nums">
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
                Parameters
              </div>

              <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3">
                <div className="flex justify-between text-[13px]">
                  <span>Fall-asleep time</span>
                  <strong>{prefs.latency} min</strong>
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
                  <span>Cycle length</span>
                  <strong>{prefs.cycleLen} min</strong>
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
                <span className="text-[13px]">Alarm tone</span>
                <select
                  value={prefs.tone}
                  onChange={(e) => setPrefs((p) => ({ ...p, tone: e.target.value as AlarmTone }))}
                  className="w-full rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-2 text-[13px] text-white outline-none"
                >
                  <option value="chimes">Chimes</option>
                  <option value="pulse">Pulse</option>
                  <option value="radar">Radar</option>
                </select>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
                <span>Gradual 25s fade-in</span>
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
                  Test Alarm Sound
                </button>
              </div>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                  History
                </span>
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#f3f4f8]"
                >
                  Clear
                </button>
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-[#84899e]">No sessions recorded.</div>
              ) : (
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
              )}
            </div>
          </main>
        )}
      </div>

      <nav className="fixed bottom-[calc(12px+env(safe-area-inset-bottom))] left-1/2 z-20 grid w-[calc(100%-32px)] max-w-[408px] -translate-x-1/2 grid-cols-3 gap-1 rounded-[18px] border border-white/12 bg-[#0f1018]/90 p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.6)] backdrop-blur-xl">
        {[
          { id: 'sleep' as const, label: 'Sleep Now', Icon: Moon },
          { id: 'plan' as const, label: 'Bedtime', Icon: Clock },
          { id: 'settings' as const, label: 'Settings', Icon: Settings }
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
          nowText={nowText}
          alarmText={armedLabel}
          cycleText={armedCycleText}
          remainingMins={remainingMins}
          wakeLockStatus={wakeLockStatus}
          noiseOn={noiseOn}
          onToggleNoise={() => setNoiseOn(soundEngine.toggleBrownNoise())}
          onShift10={shiftArmed10}
          onCancel={cancelSleepMode}
        />
      )}

      {isRinging && (
        <RingingOverlay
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
