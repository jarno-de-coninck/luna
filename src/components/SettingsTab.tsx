import { Bell, Globe, Volume2 } from 'lucide-react';
import { Toggle } from './Toggle';
import { LANG_NAMES, type LangSetting, type Strings } from '../lib/i18n';
import {
  fmtDur,
  fmtHM,
  type AlarmTone,
  type NightstandPerms,
  type OledStyle,
  type SleepPrefs,
  type SleepSession
} from '../lib/sleep';

interface ApkUpdateInfo {
  current: string;
  latest: string;
  hasUpdate: boolean;
}

interface Props {
  t: Strings;
  prefs: SleepPrefs;
  history: SleepSession[];
  nativeApp: boolean;
  nightPerms: NightstandPerms | null;
  apkUpdate: ApkUpdateInfo | null;
  onPatchPrefs: (patch: Partial<SleepPrefs>) => void;
  onTestAlarm: () => void;
  onTestNotification: () => void;
  onClearHistory: () => void;
  onDownloadApk: () => void;
}

export function SettingsTab({
  t,
  prefs,
  history,
  nativeApp,
  nightPerms,
  apkUpdate,
  onPatchPrefs,
  onTestAlarm,
  onTestNotification,
  onClearHistory,
  onDownloadApk
}: Props) {
  const recentChart = history.slice(0, 7).reverse();
  const avgSleepMins = recentChart.length
    ? Math.round(recentChart.reduce((acc, s) => acc + (s.mins || 450), 0) / recentChart.length)
    : 0;

  return (
    <main className="animate-tab flex flex-col gap-3">
      <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 p-3.5 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <Globe className="h-4 w-4 text-[#c8a2e8]" />
            <span>{t.language}</span>
          </div>
          <select
            value={prefs.lang}
            onChange={(e) => onPatchPrefs({ lang: e.target.value as LangSetting })}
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
            OLED Nightstand
          </span>
          <span className="text-[11px] font-medium text-[#c8a2e8] capitalize">{prefs.nightOledStyle}</span>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-b border-white/[0.06] pb-3 text-[13px]">
          <div className="pr-2">
            <div>Silence notifications (calls ring)</div>
            <div className="text-[11px] text-[#84899e]">Turns on calls-only DND during Nightstand</div>
            {nativeApp && prefs.nightSilenceNotifs && nightPerms && !nightPerms.dnd && (
              <button
                type="button"
                onClick={() => window.LunaAndroid?.openDndSettings?.()}
                className="mt-1.5 rounded-lg border border-[#dcc8f5]/45 bg-[#c8a2e8]/18 px-2 py-0.5 text-[11px] font-semibold text-white"
              >
                Allow DND access
              </button>
            )}
          </div>
          <Toggle
            checked={prefs.nightSilenceNotifs}
            onChange={() => onPatchPrefs({ nightSilenceNotifs: !prefs.nightSilenceNotifs })}
          />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
          <div className="pr-2">
            <div>Show silent notifications on OLED</div>
            <div className="text-[11px] text-[#84899e]">Minimal dim pills beneath the clock</div>
            {nativeApp && prefs.nightShowNotifs && nightPerms && !nightPerms.notifAccess && (
              <button
                type="button"
                onClick={() => window.LunaAndroid?.openNotifAccessSettings?.()}
                className="mt-1.5 rounded-lg border border-[#dcc8f5]/45 bg-[#c8a2e8]/18 px-2 py-0.5 text-[11px] font-semibold text-white"
              >
                Allow notification access
              </button>
            )}
          </div>
          <Toggle
            checked={prefs.nightShowNotifs}
            onChange={() => onPatchPrefs({ nightShowNotifs: !prefs.nightShowNotifs })}
          />
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <span className="text-xs text-[#84899e]">Default OLED display</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'soft', label: 'Soft' },
                { id: 'dim', label: 'Dim' },
                { id: 'red', label: 'Red' },
                { id: 'blackout', label: 'Black' }
              ] as { id: OledStyle; label: string }[]
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => onPatchPrefs({ nightOledStyle: id })}
                className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
                  prefs.nightOledStyle === id
                    ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                    : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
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
          <Toggle checked={prefs.guardEnabled} onChange={() => onPatchPrefs({ guardEnabled: !prefs.guardEnabled })} />
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
          <div>
            <div>Bedtime reminder notification</div>
            <div className="text-[11px] text-[#84899e]">Silent ping at {prefs.guardStartHour}:00 if unarmed</div>
          </div>
          <Toggle
            checked={prefs.reminderEnabled}
            onChange={() => onPatchPrefs({ reminderEnabled: !prefs.reminderEnabled })}
          />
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
                    onClick={() => onPatchPrefs({ guardStartHour: hr })}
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
                    onClick={() => onPatchPrefs({ guardIdleMins: m })}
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
                Cycles count from when your screen first turned off on the charger.
              </p>
            </div>
          </>
        )}

        {nativeApp && (
          <button
            type="button"
            onClick={onTestNotification}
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
                onClick={() => onPatchPrefs({ alarmCount: n })}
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
                    onClick={() => onPatchPrefs({ alarmGap: g })}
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
            onChange={(e) => onPatchPrefs({ latency: Number(e.target.value) })}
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
            onChange={(e) => onPatchPrefs({ cycleLen: Number(e.target.value) })}
            className="w-full accent-[#c8a2e8]"
          />
        </div>

        <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3">
          <span className="text-[13px]">{t.alarmTone}</span>
          <select
            value={prefs.tone}
            onChange={(e) => onPatchPrefs({ tone: e.target.value as AlarmTone })}
            className="w-full rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-2 text-[13px] text-white outline-none"
          >
            <option value="chimes">{t.toneChimes}</option>
            <option value="pulse">{t.tonePulse}</option>
            <option value="radar">{t.toneRadar}</option>
          </select>
        </div>

        <div className="flex items-center justify-between border-b border-white/[0.06] py-3 text-[13px]">
          <span>{t.gradualFade}</span>
          <Toggle checked={prefs.ramp} onChange={() => onPatchPrefs({ ramp: !prefs.ramp })} />
        </div>

        <div className="pt-3">
          <button
            type="button"
            onClick={onTestAlarm}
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
            onClick={onClearHistory}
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
              onClick={onDownloadApk}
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
  );
}
