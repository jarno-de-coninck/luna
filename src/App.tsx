import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Download, Moon, Settings, VolumeX } from 'lucide-react';
import {
  APK_DOWNLOAD_URL,
  type GuardStatus,
  type NightstandPerms,
  type SleepPrefs,
  type SleepSession,
  type WakeRecord,
  checkApkUpdate,
  computeBedtimes,
  fmtDur,
  fmtHM,
  getDefaultPrefs,
  hapticTap,
  isNativeAndroid,
  mirrorWebState,
  nextOccurrenceMs,
  readNativeGuardStatus,
  readNightstandPerms,
  readWakeHistory,
  resolveLang,
  restoreNativeWebState,
  setClockAlarms,
  syncNativeGuard
} from './lib/sleep';
import { TRANSLATIONS } from './lib/i18n';
import { soundEngine } from './lib/audio';
import { HeroHome } from './components/HeroHome';
import { SettingsTab } from './components/SettingsTab';
import { NightstandView } from './components/NightstandView';
import { RingingOverlay } from './components/RingingOverlay';

type MainMode = 'wake' | 'now';

function loadPrefs(): SleepPrefs {
  const defaults = getDefaultPrefs();
  try {
    const raw = localStorage.getItem('luna_prefs');
    if (raw) return { ...defaults, ...JSON.parse(raw) };
    const restored = restoreNativeWebState();
    if (restored?.prefs) return { ...defaults, ...restored.prefs };
    return defaults;
  } catch {
    return defaults;
  }
}

function loadHistory(): SleepSession[] {
  try {
    const raw = localStorage.getItem('luna_history');
    if (raw) return JSON.parse(raw);
    const restored = restoreNativeWebState();
    if (Array.isArray(restored?.history)) return restored.history;
    return [];
  } catch {
    return [];
  }
}

export default function App() {
  const [mode, setMode] = useState<MainMode>('wake');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState<SleepPrefs>(loadPrefs);
  const [history, setHistory] = useState<SleepSession[]>(loadHistory);
  const [wakeHistory, setWakeHistory] = useState<WakeRecord[]>(() => readWakeHistory());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [planWake, setPlanWake] = useState(() => loadPrefs().deadline || '07:30');
  const [selectedCycles, setSelectedCycles] = useState(5);

  const [armedTargetMs, setArmedTargetMs] = useState<number | null>(null);
  const [armedLabel, setArmedLabel] = useState('');
  const [armedInfo, setArmedInfo] = useState('');
  const [isRinging, setIsRinging] = useState(false);
  const [ringSubtitle, setRingSubtitle] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [nightPerms, setNightPerms] = useState<NightstandPerms | null>(() => readNightstandPerms());
  const [guardStatus, setGuardStatus] = useState<GuardStatus | null>(() => readNativeGuardStatus());
  const [nativeRinging, setNativeRinging] = useState(() => Boolean(window.LunaAndroid?.isAlarmRinging?.()));
  const [missingFullScreenPerm, setMissingFullScreenPerm] = useState(
    () => window.LunaAndroid?.canUseFullScreenAlarm?.() === false
  );
  const [batteryRestricted, setBatteryRestricted] = useState(
    () => window.LunaAndroid?.isIgnoringBatteryOptimizations?.() === false
  );
  const [alarmVolPct, setAlarmVolPct] = useState<number | null>(() =>
    window.LunaAndroid?.getAlarmVolumePercent ? window.LunaAndroid.getAlarmVolumePercent() : null
  );
  const [apkUpdate, setApkUpdate] = useState<{ current: string; latest: string; hasUpdate: boolean } | null>(null);
  const [updateState, setUpdateState] = useState<{ status: string; percent: number }>({ status: 'idle', percent: 0 });
  const [toast, setToast] = useState('');

  const t = TRANSLATIONS[resolveLang(prefs.lang)] || TRANSLATIONS.en;
  const nativeApp = isNativeAndroid();
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoTriggeredVerRef = useRef<string | null>(null);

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
    mirrorWebState(prefs, history);
  }, [prefs]);

  useEffect(() => {
    localStorage.setItem('luna_history', JSON.stringify(history));
    mirrorWebState(prefs, history);
  }, [history]);

  const triggerApkInstall = () => {
    if (window.LunaAndroid?.installApkUpdate) {
      window.LunaAndroid.installApkUpdate(APK_DOWNLOAD_URL);
    } else if (window.LunaAndroid?.openExternalUrl) {
      window.LunaAndroid.openExternalUrl(APK_DOWNLOAD_URL);
    } else {
      window.open(APK_DOWNLOAD_URL, '_blank');
    }
  };

  const runUpdateCheck = (manual = false) => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update().catch(() => {}))
        .catch(() => {});
    }
    checkApkUpdate().then((info) => {
      if (!info) {
        if (manual) showToast(t.toastUpToDate);
        return;
      }
      setApkUpdate(info);
      if (info.hasUpdate) {
        if (
          !manual &&
          prefs.autoUpdate &&
          autoTriggeredVerRef.current !== info.latest &&
          window.LunaAndroid?.installApkUpdate &&
          window.LunaAndroid?.canInstallUpdates?.()
        ) {
          autoTriggeredVerRef.current = info.latest;
          window.LunaAndroid.installApkUpdate(APK_DOWNLOAD_URL);
        }
      } else if (manual) {
        showToast(t.toastUpToDateVer(info.current));
      }
    });
  };

  useEffect(() => {
    window.__lunaUpdateProgress = (percent: number, status: string) => {
      setUpdateState({ percent, status });
      if (status === 'permission') {
        showToast(t.toastAllowInstalls);
      } else if (status === 'error') {
        showToast(t.toastDownloadFailed);
      }
    };
    return () => {
      delete window.__lunaUpdateProgress;
    };
  }, [t.toastAllowInstalls, t.toastDownloadFailed]);

  useEffect(() => {
    runUpdateCheck(false);
  }, []);

  const recordSession = (wakeMs: number, info: string, mins: number) => {
    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const entry: SleepSession = { date, wake: fmtHM(new Date(wakeMs)), info, mins };
    setHistory((prev) => [entry, ...prev.filter((i) => i.date !== date)].slice(0, 14));
  };

  const minuteBucket = Math.floor(nowMs / 60000) * 60000;
  const bedtimes = useMemo(() => computeBedtimes(minuteBucket, planWake, prefs, t), [minuteBucket, planWake, prefs, t]);
  const activeBedtime = bedtimes.find((b) => b.cycles === selectedCycles) || bedtimes[1] || bedtimes[0];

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
      setWakeHistory(readWakeHistory());
      setNativeRinging(Boolean(window.LunaAndroid?.isAlarmRinging?.()));
      setMissingFullScreenPerm(window.LunaAndroid?.canUseFullScreenAlarm?.() === false);
      setBatteryRestricted(window.LunaAndroid?.isIgnoringBatteryOptimizations?.() === false);
      if (window.LunaAndroid?.getAlarmVolumePercent) {
        setAlarmVolPct(window.LunaAndroid.getAlarmVolumePercent());
      }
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
        window.LunaAndroid?.setNightstandActive?.(false, false);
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
    acquireWakeLock();
    window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs);
    soundEngine.startKeepAlive(hm, info);
  };

  const handleArmAlarms = () => {
    hapticTap();
    const mins = selectedCycles * prefs.cycleLen;
    const label = `luna (${t.cycleCount(selectedCycles)})`;
    const sessionInfo = `${t.cycleCount(selectedCycles)} · ${fmtDur(mins)}`;

    if (mode === 'now') {
      const firstWakeMs = Date.now() + (prefs.latency + mins) * 60000;
      const res = setClockAlarms(firstWakeMs, label, prefs.alarmCount, prefs.alarmGap, undefined, selectedCycles);
      setGuardStatus(readNativeGuardStatus());
      recordSession(firstWakeMs, sessionInfo, mins);
      if (!res.native) {
        startNightstandFor(firstWakeMs, sessionInfo);
      } else if (res.times.length > 1) {
        showToast(t.toastArmedMulti(res.times.length, `${res.times[0]} - ${res.times[res.times.length - 1]}`));
      } else {
        showToast(t.toastArmedSingle(res.times[0]));
      }
      return;
    }

    const finalWakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
    const spanMins = Math.max(0, prefs.alarmCount - 1) * prefs.alarmGap;
    const firstAlarmMs = finalWakeMs - spanMins * 60000;
    const res = setClockAlarms(firstAlarmMs, label, prefs.alarmCount, prefs.alarmGap, finalWakeMs, selectedCycles);
    setGuardStatus(readNativeGuardStatus());
    recordSession(finalWakeMs, sessionInfo, mins);
    if (!res.native) {
      startNightstandFor(firstAlarmMs, sessionInfo);
    } else if (res.times.length > 1) {
      showToast(t.toastArmedMulti(res.times.length, `${res.times[0]} - ${res.times[res.times.length - 1]}`));
    } else {
      showToast(t.toastArmedSingle(res.times[0]));
    }
  };

  const handleCancelAlarms = () => {
    window.LunaAndroid?.cancelAutoAlarms?.();
    setGuardStatus(readNativeGuardStatus());
    showToast(t.toastCancelled);
  };

  const handleStartNightstand = () => {
    const mins = selectedCycles * prefs.cycleLen;
    const info = `${t.cycleCount(selectedCycles)} · ${fmtDur(mins)}`;
    if (mode === 'now') {
      const wakeMs = Date.now() + (prefs.latency + mins) * 60000;
      startNightstandFor(wakeMs, info);
    } else {
      const wakeMs = nextOccurrenceMs(Date.now(), planWake, 30);
      startNightstandFor(wakeMs, info);
    }
  };

  const handleTestAlarm = () => {
    if (nativeApp && window.LunaAndroid?.testNativeAlarm) {
      window.LunaAndroid.testNativeAlarm();
      showToast(t.toastTestScheduled);
      return;
    }
    soundEngine.unlock();
    setIsRinging(true);
    setRingSubtitle(t.soundPreview);
    soundEngine.startAlarm(prefs.tone, false);
  };

  const nowText = fmtHM(new Date(nowMs));
  const remainingMins = armedTargetMs ? Math.ceil((armedTargetMs - nowMs) / 60000) : 0;

  return (
    <div className="bg-luna flex min-h-dvh w-full justify-center">
      <div className="flex min-h-dvh w-full max-w-[440px] flex-col gap-3 px-5 pt-[calc(14px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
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
            <div className="flex items-center gap-2 text-[13px] font-bold tracking-[0.2em] lowercase text-[#e5d4f7]">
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
                  setMode((m) => (m === 'wake' ? 'now' : 'wake'));
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  mode === 'now'
                    ? 'border-[#dcc8f5]/60 bg-[#c8a2e8]/22 text-white'
                    : 'border-white/10 bg-white/[0.05] text-[#9ea3b8]'
                }`}
              >
                {mode === 'now' ? t.wakeAt : t.sleepNow}
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setSettingsOpen(true);
                }}
                aria-label={t.navSettings}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-[#9ea3b8] active:bg-white/12"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          )}
        </header>

        {nativeRinging && (
          <button
            type="button"
            onClick={() => {
              hapticTap();
              window.LunaAndroid?.stopRingingAlarm?.();
              setNativeRinging(false);
              setGuardStatus(readNativeGuardStatus());
              showToast(t.toastStopped);
            }}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-rose-400/60 bg-rose-500/25 px-4 py-3 text-left text-xs font-semibold text-white active:bg-rose-500/40"
          >
            <span>{t.alarmRinging}</span>
            <span className="rounded-full bg-rose-500/80 px-3 py-1 text-[11px] font-bold">{t.stop}</span>
          </button>
        )}

        {!settingsOpen && missingFullScreenPerm && (
          <button
            type="button"
            onClick={() => {
              hapticTap();
              window.LunaAndroid?.openFullScreenAlarmSettings?.();
            }}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-amber-300/45 bg-amber-300/12 px-3.5 py-2.5 text-left text-xs text-amber-100 active:bg-amber-300/20"
          >
            <span>{t.allowFullScreenBanner}</span>
            <span className="shrink-0 rounded-full bg-amber-300/25 px-2.5 py-0.5 text-[10px] font-semibold">
              {t.allow}
            </span>
          </button>
        )}

        {!settingsOpen && !missingFullScreenPerm && batteryRestricted && (
          <button
            type="button"
            onClick={() => {
              hapticTap();
              window.LunaAndroid?.requestIgnoreBatteryOptimizations?.();
            }}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-amber-300/45 bg-amber-300/12 px-3.5 py-2.5 text-left text-xs text-amber-100 active:bg-amber-300/20"
          >
            <span>{t.allowBatteryBanner}</span>
            <span className="shrink-0 rounded-full bg-amber-300/25 px-2.5 py-0.5 text-[10px] font-semibold">
              {t.allow}
            </span>
          </button>
        )}

        {!settingsOpen && alarmVolPct !== null && alarmVolPct < 30 && (
          <button
            type="button"
            onClick={() => {
              hapticTap();
              window.LunaAndroid?.raiseAlarmVolume?.();
              if (window.LunaAndroid?.getAlarmVolumePercent) {
                setAlarmVolPct(window.LunaAndroid.getAlarmVolumePercent());
              }
            }}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-amber-300/45 bg-amber-300/12 px-3.5 py-2 text-left text-xs text-amber-100 active:bg-amber-300/20"
          >
            <span className="flex items-center gap-2">
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-amber-200" />
              <span>{t.lowVolumeBanner(alarmVolPct)}</span>
            </span>
            <span className="shrink-0 rounded-full bg-amber-300/25 px-2.5 py-0.5 text-[10px] font-semibold">
              {t.raise}
            </span>
          </button>
        )}

        {!settingsOpen && apkUpdate?.hasUpdate && (
          <button
            type="button"
            disabled={updateState.status === 'downloading'}
            onClick={triggerApkInstall}
            className="flex items-center justify-between gap-2 rounded-[14px] border border-[#dcc8f5]/45 bg-[#c8a2e8]/15 px-3.5 py-2 text-left text-xs text-white active:bg-[#c8a2e8]/25 disabled:opacity-90"
          >
            <span className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 text-[#e5d4f7]" />
              <span>
                {updateState.status === 'downloading'
                  ? t.downloadingVersion(apkUpdate.latest, updateState.percent)
                  : updateState.status === 'installing'
                    ? t.installingVersion(apkUpdate.latest)
                    : t.updateReady(apkUpdate.latest)}
              </span>
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
              {updateState.status === 'downloading' ? `${updateState.percent}%` : t.update}
            </span>
          </button>
        )}

        {settingsOpen ? (
          <SettingsTab
            t={t}
            prefs={prefs}
            history={history}
            wakeHistory={wakeHistory}
            nativeApp={nativeApp}
            nightPerms={nightPerms}
            apkUpdate={apkUpdate}
            updateState={updateState}
            onPatchPrefs={patchPrefs}
            onTestAlarm={handleTestAlarm}
            onClearHistory={() => setHistory([])}
            onDownloadApk={triggerApkInstall}
            onCheckUpdates={() => runUpdateCheck(true)}
          />
        ) : (
          <HeroHome
            t={t}
            mode={mode}
            nowMs={minuteBucket}
            prefs={prefs}
            planWake={planWake}
            cycles={selectedCycles}
            activeBedtime={activeBedtime}
            guardStatus={guardStatus}
            onPlanWakeChange={(val) => {
              setPlanWake(val);
              patchPrefs({ deadline: val });
            }}
            onSelectCycles={(c) => setSelectedCycles(c)}
            onArmAlarms={handleArmAlarms}
            onCancelAlarms={handleCancelAlarms}
            onStartNightstand={handleStartNightstand}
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
            window.LunaAndroid?.setNightstandActive?.(false, false);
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
            window.LunaAndroid?.setNightstandActive?.(true, prefs.nightSilenceNotifs);
            soundEngine.startKeepAlive(hm, t.snooze9m);
            showToast(t.toastSnoozed);
          }}
          onDismiss={() => {
            soundEngine.stopAlarmTimers();
            soundEngine.stopKeepAlive();
            releaseWakeLock();
            window.LunaAndroid?.setNightstandActive?.(false, false);
            if (armedTargetMs && armedInfo) recordSession(Date.now(), armedInfo, selectedCycles * prefs.cycleLen);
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
