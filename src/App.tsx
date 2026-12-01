import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Download, Moon, Settings } from 'lucide-react';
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
import { SleepTab } from './components/SleepTab';
import { BedtimeTab } from './components/BedtimeTab';
import { SettingsTab } from './components/SettingsTab';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type MainMode = 'wake' | 'sleep' | 'nap';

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
  const [mode, setMode] = useState<MainMode>('wake');
  const [settingsOpen, setSettingsOpen] = useState(false);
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
    () => (mode === 'nap' ? computeNapOptions(minuteBucket, prefs, t) : computeSleepOptions(minuteBucket, prefs, t)),
    [mode, minuteBucket, prefs, t]
  );
  const smartOption = mode === 'sleep' ? wakeOptions.find((o) => o.smart) : undefined;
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
    const refreshNative = () => {
      setGuardStatus(readNativeGuardStatus());
      setNightPerms(readNightstandPerms());
      if (armedTargetMs && !isRinging) acquireWakeLock();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshNative();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', refreshNative);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', refreshNative);
    };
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

  const startNightstandFor = (wakeMs: number, info: string) => {
    hapticTap();
    soundEngine.unlock();
    window.LunaAndroid?.markAlarmSetTonight?.();
    const hm = fmtHM(new Date(wakeMs));
    setArmedTargetMs(wakeMs);
    setArmedLabel(hm);
    setArmedInfo(info);
    setNightNotifs([]);
    acquireWakeLock();
    window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs, false);
    soundEngine.startKeepAlive(hm, info);
  };

  const handleArmForSleepNow = () => {
    if (!selectedOption) return;
    hapticTap();
    const isNap = mode === 'nap';
    const label = selectedOption.cycles ? `luna (${t.cycleCount(selectedOption.cycles)})` : `luna (${t.modeNap})`;
    const count = isNap ? 1 : prefs.alarmCount;
    const deadlineCapMs =
      !isNap && prefs.deadlineOn && selectedOption.smart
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
    if (!isNap) recordSession(selectedOption.wakeMs, selectedOption.label, selectedOption.mins);
    if (!res.native) {
      startNightstandFor(selectedOption.wakeMs, selectedOption.label);
    } else if (res.times.length > 1) {
      showToast(`Armed ${res.times.length} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    } else {
      showToast(`Alarm set for ${res.times[0]}`);
    }
  };

  const handleArmForWakeAt = () => {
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
    if (!res.native) {
      startNightstandFor(firstAlarmMs, activeBedtime.label);
    } else if (res.times.length > 1) {
      showToast(`Armed ${res.times.length} alarms (${res.times[0]} - ${res.times[res.times.length - 1]})`);
    } else {
      showToast(`Alarm set for ${res.times[0]}`);
    }
  };

  const openApkDownload = () => {
    if (window.LunaAndroid?.openExternalUrl) window.LunaAndroid.openExternalUrl(APK_DOWNLOAD_URL);
    else window.open(APK_DOWNLOAD_URL, '_blank');
  };

  const nowText = fmtHM(new Date(nowMs));
  const fallAsleepText = fmtHM(
    new Date(minuteBucket + (mode === 'nap' ? Math.min(prefs.latency, 10) : prefs.latency) * 60000)
  );
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;

  return (
    <div className="bg-luna flex min-h-dvh w-full justify-center">
      <div className="flex min-h-dvh w-full max-w-[440px] flex-col gap-3 px-4 pt-[calc(14px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between">
          {settingsOpen ? (
            <button
              type="button"
              onClick={() => {
                hapticTap();
                setSettingsOpen(false);
              }}
              className="flex items-center gap-1.5 text-sm font-semibold text-white active:opacity-75"
            >
              <ChevronLeft className="h-4 w-4 text-[#c8a2e8]" />
              <span>{t.navSettings}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-[13px] font-bold tracking-[0.18em] lowercase">
              <Moon className="h-4 w-4 text-[#c8a2e8]" />
              <span>luna</span>
            </div>
          )}

          {!settingsOpen && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setSettingsOpen(true);
                }}
                className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[11px] text-[#84899e] active:bg-white/10"
              >
                {prefs.alarmCount > 1 ? `${prefs.alarmCount}x · ` : ''}
                {t.toSleepPill(prefs.latency)}
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setSettingsOpen(true);
                }}
                aria-label={t.navSettings}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-[#cfd4e6] active:bg-white/12"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          )}
        </header>

        {!settingsOpen && apkUpdate?.hasUpdate && (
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

        {!settingsOpen && guardStatus?.autoSetActive && (
          <div className="flex items-center justify-between gap-2 rounded-[14px] border border-emerald-300/30 bg-emerald-300/10 px-3.5 py-2 text-xs">
            <span className="tabular-nums text-emerald-200">
              {guardStatus.autoCount > 1 ? `${guardStatus.autoCount} alarms` : 'Alarm'} armed:{' '}
              <strong>{guardStatus.autoTime}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                window.LunaAndroid?.cancelAutoAlarms?.();
                setGuardStatus(readNativeGuardStatus());
                showToast('Alarms cancelled');
              }}
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white"
            >
              {t.cancel}
            </button>
          </div>
        )}

        {!settingsOpen && (
          <div className="grid grid-cols-3 gap-1 rounded-[14px] border border-white/10 bg-[#14151e]/75 p-1 backdrop-blur-xl">
            {(
              [
                { id: 'wake', label: t.navBedtime },
                { id: 'sleep', label: t.navSleep },
                { id: 'nap', label: t.modeNap }
              ] as { id: MainMode; label: string }[]
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  hapticTap();
                  setMode(id);
                  if (id === 'nap') setSelectedIdx(1);
                  else if (id === 'sleep') setSelectedIdx(2);
                }}
                className={`rounded-[10px] py-2 text-xs font-semibold transition ${
                  mode === id
                    ? 'bg-gradient-to-b from-[#dcc8f5]/24 to-[#947cd4]/28 text-white shadow-sm'
                    : 'text-[#84899e]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {settingsOpen ? (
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
        ) : mode === 'wake' ? (
          <BedtimeTab
            t={t}
            prefs={prefs}
            planWake={planWake}
            bedtimes={bedtimes}
            recommended={recommendedBedtime}
            activeBedtime={activeBedtime}
            onPlanWakeChange={(val) => {
              setPlanWake(val);
              patchPrefs({ deadline: val });
            }}
            onSelectCycles={(c) => {
              hapticTap();
              setSelectedBedCycles(c);
            }}
            onArmAlarms={handleArmForWakeAt}
            onStartNightstand={() => {
              const wakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
              startNightstandFor(wakeMs, activeBedtime.label);
            }}
          />
        ) : (
          <SleepTab
            t={t}
            nowText={nowText}
            fallAsleepText={fallAsleepText}
            sleepMode={mode === 'nap' ? 'nap' : 'sleep'}
            prefs={prefs}
            wakeOptions={wakeOptions}
            selectedIdx={safeSelectedIdx}
            selectedOption={selectedOption}
            smartOption={smartOption}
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
            onArmAlarms={handleArmForSleepNow}
            onStartNightstand={() => {
              if (selectedOption) startNightstandFor(selectedOption.wakeMs, selectedOption.label);
            }}
          />
        )}
      </div>

      {armedTargetMs !== null && !isRinging && (
        <NightstandView
          t={t}
          nowText={nowText}
          alarmText={armedLabel}
          remainingMins={remainingMins}
          initialStyle={prefs.nightOledStyle}
          dndActive={prefs.nightSilenceNotifs && (!nightPerms || nightPerms.dnd)}
          showNotifs={false}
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
            window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs, false);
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
