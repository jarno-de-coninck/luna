import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Download, Moon, Settings } from 'lucide-react';
import {
  APK_DOWNLOAD_URL,
  type GuardStatus,
  type NightNotif,
  type NightstandPerms,
  type SleepPrefs,
  type SleepSession,
  checkApkUpdate,
  computeBedtimes,
  computeNapOptions,
  computeSleepOptions,
  downloadCalendarEvent,
  fmtHM,
  getDefaultPrefs,
  hapticTap,
  isNativeAndroid,
  nextOccurrenceMs,
  readNativeGuardStatus,
  readNightstandPerms,
  resolveLang,
  setClockAlarms,
  syncNativeGuard
} from './lib/sleep';
import { TRANSLATIONS } from './lib/i18n';
import { soundEngine } from './lib/audio';
import { SleepTab, type SleepMode } from './components/SleepTab';
import { BedtimeTab } from './components/BedtimeTab';
import { SettingsTab } from './components/SettingsTab';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type Tab = 'sleep' | 'plan' | 'settings';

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
  const [selectedBedCycles, setSelectedBedCycles] = useState(5);

  const [armedTargetMs, setArmedTargetMs] = useState<number | null>(null);
  const [armedLabel, setArmedLabel] = useState('');
  const [armedInfo, setArmedInfo] = useState('');
  const [isRinging, setIsRinging] = useState(false);
  const [ringSubtitle, setRingSubtitle] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [nightNotifs, setNightNotifs] = useState<NightNotif[]>([]);
  const [nightPerms, setNightPerms] = useState<NightstandPerms | null>(() => readNightstandPerms());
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
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2500);
  };

  const patchPrefs = (patch: Partial<SleepPrefs>) => {
    hapticTap();
    setPrefs((prev) => ({ ...prev, ...patch }));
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
    setHistory((prev) => [entry, ...prev.filter((i) => i.date !== date)].slice(0, 14));
  };

  const minuteBucket = Math.floor(nowMs / 60000) * 60000;
  const wakeOptions = useMemo(
    () => (sleepMode === 'sleep' ? computeSleepOptions(minuteBucket, prefs, t) : computeNapOptions(minuteBucket, prefs, t)),
    [sleepMode, minuteBucket, prefs, t]
  );
  const smartOption = sleepMode === 'sleep' ? wakeOptions.find((o) => o.smart) : undefined;
  const safeSelectedIdx = Math.min(selectedIdx, Math.max(0, wakeOptions.length - 1));
  const selectedOption = wakeOptions[safeSelectedIdx];

  const bedtimes = useMemo(() => computeBedtimes(minuteBucket, planWake, prefs, t), [minuteBucket, planWake, prefs, t]);
  const recommendedBedtime = useMemo(() => {
    return bedtimes.find((b) => b.cycles === 5 && !b.passed) || bedtimes.find((b) => !b.passed) || bedtimes[bedtimes.length - 1];
  }, [bedtimes]);
  const activeBedtime = bedtimes.find((b) => b.cycles === selectedBedCycles) || recommendedBedtime;

  useEffect(() => {
    window.__lunaNotifs = (json: string) => {
      try {
        setNightNotifs(JSON.parse(json) as NightNotif[]);
      } catch {
        // Ignore
      }
    };
    return () => {
      delete window.__lunaNotifs;
    };
  }, []);

  const acquireWakeLock = async () => {
    window.LunaAndroid?.setKeepScreenOn?.(true);
    if ('wakeLock' in navigator) {
      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {
        // Ignore
      }
    }
  };

  const releaseWakeLock = () => {
    window.LunaAndroid?.setKeepScreenOn?.(false);
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setGuardStatus(readNativeGuardStatus());
        setNightPerms(readNightstandPerms());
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
        window.LunaAndroid?.setNightstandActive?.(false, false, false);
        soundEngine.startAlarm(prefs.tone, prefs.ramp);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [armedTargetMs, isRinging, armedInfo, prefs.tone, prefs.ramp, t.endOfCycle]);

  const startSleepMode = () => {
    if (!selectedOption) return;
    hapticTap();
    soundEngine.unlock();
    window.LunaAndroid?.markAlarmSetTonight?.();
    const hm = fmtHM(new Date(selectedOption.wakeMs));
    setArmedTargetMs(selectedOption.wakeMs);
    setArmedLabel(hm);
    setArmedInfo(selectedOption.label);
    setNightNotifs([]);
    acquireWakeLock();
    window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs, prefs.nightShowNotifs);
    soundEngine.startKeepAlive(hm, selectedOption.label);
  };

  const handleSetClockForSleep = () => {
    if (!selectedOption) return;
    hapticTap();
    const label = selectedOption.cycles ? `luna (${t.cycleCount(selectedOption.cycles)})` : `luna (${t.modeNap})`;
    const count = sleepMode === 'nap' ? 1 : prefs.alarmCount;
    const deadlineCapMs =
      sleepMode === 'sleep' && prefs.deadlineOn && selectedOption.smart
        ? nextOccurrenceMs(Date.now(), prefs.deadline, 15)
        : undefined;
    const res = setClockAlarms(
      selectedOption.wakeMs,
      label,
      count,
      prefs.alarmGap,
      deadlineCapMs,
      selectedOption.cycles || 1
    );
    setGuardStatus(readNativeGuardStatus());
    if (sleepMode === 'sleep') recordSession(selectedOption.wakeMs, selectedOption.label, selectedOption.mins);
    if (!res.native) showToast(t.toastCopiedApk(res.times[0]));
    else if (res.times.length > 1) showToast(`Armed ${res.times.length} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    else showToast(t.toastOpeningClock(res.times[0]));
  };

  const handleSetClockForPlan = () => {
    hapticTap();
    const finalWakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
    const spanMins = Math.max(0, prefs.alarmCount - 1) * prefs.alarmGap;
    const firstAlarmMs = finalWakeMs - spanMins * 60000;
    const res = setClockAlarms(
      firstAlarmMs,
      `luna (${t.cycleCount(activeBedtime.cycles)})`,
      prefs.alarmCount,
      prefs.alarmGap,
      finalWakeMs,
      activeBedtime.cycles
    );
    setGuardStatus(readNativeGuardStatus());
    recordSession(finalWakeMs, activeBedtime.label, activeBedtime.mins);
    if (!res.native) showToast(t.toastCopiedApk(res.times[0]));
    else if (res.times.length > 1) showToast(`Armed ${res.times.length} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    else showToast(t.toastOpeningClock(res.times[0]));
  };

  const openApkDownload = () => {
    if (window.LunaAndroid?.openExternalUrl) window.LunaAndroid.openExternalUrl(APK_DOWNLOAD_URL);
    else window.open(APK_DOWNLOAD_URL, '_blank');
  };

  const nowText = fmtHM(new Date(nowMs));
  const fallAsleepText = fmtHM(
    new Date(minuteBucket + (sleepMode === 'nap' ? Math.min(prefs.latency, 10) : prefs.latency) * 60000)
  );
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;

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
          <SleepTab
            t={t}
            nowText={nowText}
            fallAsleepText={fallAsleepText}
            sleepMode={sleepMode}
            prefs={prefs}
            wakeOptions={wakeOptions}
            selectedIdx={safeSelectedIdx}
            selectedOption={selectedOption}
            smartOption={smartOption}
            guardStatus={guardStatus}
            nativeApp={nativeApp}
            onModeChange={(mode) => {
              hapticTap();
              setSleepMode(mode);
              setSelectedIdx(mode === 'nap' ? 1 : 2);
            }}
            onSelectIdx={(idx) => {
              hapticTap();
              setSelectedIdx(idx);
            }}
            onDeadlineChange={(val) => {
              patchPrefs({ deadline: val });
              setPlanWake(val);
            }}
            onDeadlineToggle={() => {
              const next = !prefs.deadlineOn;
              patchPrefs({ deadlineOn: next });
              if (next) {
                const nextOpts = computeSleepOptions(minuteBucket, { ...prefs, deadlineOn: true }, t);
                const smartIdx = nextOpts.findIndex((o) => o.smart);
                if (smartIdx >= 0) setSelectedIdx(smartIdx);
              } else {
                setSelectedIdx(2);
              }
            }}
            onSetClock={handleSetClockForSleep}
            onStartNightstand={startSleepMode}
            onExportCalendar={() => {
              if (!selectedOption) return;
              const hm = downloadCalendarEvent(selectedOption.wakeMs, `luna (${selectedOption.label})`, 'wake');
              showToast(t.toastSavedCal(hm));
            }}
            onCancelAutoAlarm={() => {
              window.LunaAndroid?.cancelAutoAlarms?.();
              setGuardStatus(readNativeGuardStatus());
              showToast('Auto-alarm cancelled');
            }}
          />
        )}

        {tab === 'plan' && (
          <BedtimeTab
            t={t}
            prefs={prefs}
            planWake={planWake}
            bedtimes={bedtimes}
            recommended={recommendedBedtime}
            activeBedtime={activeBedtime}
            onPlanWakeChange={setPlanWake}
            onSelectCycles={(c) => {
              hapticTap();
              setSelectedBedCycles(c);
            }}
            onSetAlarm={handleSetClockForPlan}
            onSetReminder={() => {
              const hm = downloadCalendarEvent(
                activeBedtime.bedMs,
                `luna (${t.cycleCount(activeBedtime.cycles)} · ${planWake})`,
                'bedtime'
              );
              showToast(t.toastSavedReminder(hm));
            }}
          />
        )}

        {tab === 'settings' && (
          <SettingsTab
            t={t}
            prefs={prefs}
            history={history}
            nativeApp={nativeApp}
            nightPerms={nightPerms}
            apkUpdate={apkUpdate}
            onPatchPrefs={patchPrefs}
            onTestAlarm={() => {
              soundEngine.unlock();
              setIsRinging(true);
              setRingSubtitle(t.soundPreview);
              soundEngine.startAlarm(prefs.tone, false);
            }}
            onClearHistory={() => setHistory([])}
            onDownloadApk={openApkDownload}
          />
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
            onClick={() => {
              hapticTap();
              setTab(id);
            }}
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
          remainingMins={remainingMins}
          initialStyle={prefs.nightOledStyle}
          dndActive={prefs.nightSilenceNotifs && (!nightPerms || nightPerms.dnd)}
          showNotifs={prefs.nightShowNotifs}
          notifs={nightNotifs}
          noiseOn={noiseOn}
          onStyleChange={(style) => patchPrefs({ nightOledStyle: style })}
          onToggleNoise={() => setNoiseOn(soundEngine.toggleBrownNoise())}
          onShift10={() => {
            const nextMs = armedTargetMs + 10 * 60000;
            const hm = fmtHM(new Date(nextMs));
            setArmedTargetMs(nextMs);
            setArmedLabel(hm);
            soundEngine.startKeepAlive(hm, armedInfo);
            showToast(t.toastShifted(hm));
          }}
          onCancel={() => {
            soundEngine.toggleBrownNoise(true);
            setNoiseOn(false);
            soundEngine.stopKeepAlive();
            releaseWakeLock();
            window.LunaAndroid?.setNightstandActive?.(false, false, false);
            setNightNotifs([]);
            setArmedTargetMs(null);
          }}
        />
      )}

      {isRinging && (
        <RingingOverlay
          t={t}
          nowText={nowText}
          subtitle={ringSubtitle}
          onSnooze={() => {
            soundEngine.stopAlarmTimers();
            setIsRinging(false);
            const nextMs = Date.now() + 9 * 60000;
            const hm = fmtHM(new Date(nextMs));
            setArmedTargetMs(nextMs);
            setArmedLabel(hm);
            setArmedInfo(t.snooze9m);
            acquireWakeLock();
            window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs, prefs.nightShowNotifs);
            soundEngine.startKeepAlive(hm, t.snooze9m);
            showToast(t.toastSnoozed);
          }}
          onDismiss={() => {
            soundEngine.stopAlarmTimers();
            soundEngine.stopKeepAlive();
            releaseWakeLock();
            window.LunaAndroid?.setNightstandActive?.(false, false, false);
            if (armedTargetMs && armedInfo) recordSession(Date.now(), armedInfo, selectedOption?.mins || 450);
            setIsRinging(false);
            setArmedTargetMs(null);
          }}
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
