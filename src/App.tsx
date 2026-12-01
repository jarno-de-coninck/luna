import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, Calendar, Clock, Moon, Settings, Volume2 } from 'lucide-react';
import {
  DEFAULT_PREFS,
  type AlarmTone,
  type SleepPrefs,
  type SleepSession,
  computeBedtimes,
  computeWakeOptions,
  downloadCalendarAlarm,
  fmtHM,
  triggerAndroidClockIntent
} from './lib/sleep';
import { soundEngine } from './lib/audio';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type Tab = 'sleep' | 'plan' | 'settings';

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
  const [planWake, setPlanWake] = useState('07:30');

  const [armedTargetMs, setArmedTargetMs] = useState<number | null>(null);
  const [armedLabel, setArmedLabel] = useState('');
  const [armedCycleText, setArmedCycleText] = useState('');
  const [armedInfo, setArmedInfo] = useState('');
  const [isRinging, setIsRinging] = useState(false);
  const [ringSubtitle, setRingSubtitle] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [wakeLockStatus, setWakeLockStatus] = useState('Background audio');
  const [toast, setToast] = useState('');

  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2500);
  };

  useEffect(() => {
    localStorage.setItem('luna_prefs', JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    localStorage.setItem('luna_history', JSON.stringify(history));
  }, [history]);

  // Minute-aligned wake options
  const minuteBucket = Math.floor(nowMs / 60000) * 60000;
  const wakeOptions = useMemo(() => computeWakeOptions(minuteBucket, prefs), [minuteBucket, prefs]);
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, wakeOptions.length - 1));
  const selectedOption = wakeOptions[safeSelectedIdx];

  const bedtimes = useMemo(() => computeBedtimes(planWake, prefs), [planWake, prefs]);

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

  // 1-second clock & alarm trigger check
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
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;

  return (
    <div className="bg-luna flex min-h-dvh w-full justify-center">
      <div className="flex min-h-dvh w-full max-w-[440px] flex-col gap-3.5 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(88px+env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-bold tracking-[0.18em] lowercase">
            <Moon className="h-4 w-4 text-[#c8a2e8]" />
            <span>luna</span>
          </div>
          <div className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[11px] text-[#84899e]">
            +{prefs.latency}m onset
          </div>
        </header>

        {tab === 'sleep' && (
          <main className="flex flex-col gap-3.5">
            <div className="py-3 text-center">
              <div className="bg-gradient-to-b from-white to-[#cfd7f0] bg-clip-text text-[58px] font-semibold tracking-[-0.04em] tabular-nums leading-none text-transparent">
                {nowText}
              </div>
              <p className="mt-2 text-xs text-[#84899e]">Select a cycle before putting your phone down</p>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold">Latest wake-up</div>
                  <div className="text-[11px] text-[#84899e]">Auto-pick best cycle before cutoff</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={prefs.deadline}
                    onChange={(e) => setPrefs((p) => ({ ...p, deadline: e.target.value || '07:30' }))}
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
                      className={`flex flex-col items-start gap-0.5 rounded-[14px] border p-3 text-left transition active:scale-[0.97] ${
                        active
                          ? 'border-[#dcc8f5]/70 bg-gradient-to-br from-[#c8a2e8]/20 to-[#b8c8ec]/10 shadow-[0_0_20px_rgba(200,162,232,0.18)]'
                          : 'border-white/10 bg-white/[0.035]'
                      }`}
                    >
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

            <button
              type="button"
              onClick={startSleepMode}
              className="flex w-full items-center justify-center gap-2 rounded-[15px] border border-white/25 bg-gradient-to-b from-[#dcc8f5]/28 to-[#947cd4]/34 py-3.5 text-[15px] font-semibold text-white shadow-[0_10px_28px_rgba(148,124,212,0.24)] active:scale-[0.98]"
            >
              <Moon className="h-4 w-4" />
              <span>
                Arm Alarm {selectedOption ? `· ${fmtHM(new Date(selectedOption.wakeMs))}` : ''}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!selectedOption) return;
                  const res = triggerAndroidClockIntent(selectedOption);
                  showToast(res.native ? `Setting ${res.hm} in Clock` : `Copied ${res.hm} · Use APK for Clock`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
              >
                <AlarmClock className="h-3.5 w-3.5" />
                Set in Clock
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedOption) return;
                  const hm = downloadCalendarAlarm(selectedOption);
                  showToast(`Saved ${hm} calendar alert`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.055] py-2.5 text-xs font-medium text-[#f3f4f8] active:bg-white/12"
              >
                <Calendar className="h-3.5 w-3.5" />
                Calendar Alert
              </button>
            </div>
          </main>
        )}

        {tab === 'plan' && (
          <main className="flex flex-col gap-3.5">
            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">Wake-up target</div>
                  <div className="text-[11px] text-[#84899e]">Recommended times to get in bed</div>
                </div>
                <input
                  type="time"
                  value={planWake}
                  onChange={(e) => setPlanWake(e.target.value)}
                  className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1.5 text-[15px] font-semibold text-white outline-none focus:border-[#c8a2e8]"
                />
              </div>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#84899e]">
                Bedtime Windows
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {bedtimes.map((b) => (
                  <div
                    key={b.cycles}
                    className={`flex flex-col gap-0.5 rounded-[14px] border p-3 ${
                      b.optimal
                        ? 'border-[#dcc8f5]/70 bg-gradient-to-br from-[#c8a2e8]/20 to-[#b8c8ec]/10'
                        : 'border-white/10 bg-white/[0.035]'
                    }`}
                  >
                    <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">
                      {b.time}
                    </span>
                    <span className="text-[11px] text-[#84899e]">{b.label}</span>
                    <span
                      className={`mt-1 self-start rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        b.optimal ? 'bg-emerald-300/15 text-emerald-300' : 'bg-white/[0.07] text-[#dce6ff]'
                      }`}
                    >
                      {b.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </main>
        )}

        {tab === 'settings' && (
          <main className="flex flex-col gap-3.5">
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
          { id: 'sleep' as const, label: 'Sleep', Icon: Moon },
          { id: 'plan' as const, label: 'Plan', Icon: Clock },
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
