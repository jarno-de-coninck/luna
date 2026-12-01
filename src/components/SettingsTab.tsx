import { useState, type ReactNode } from 'react';
import { AlarmClock, ChevronDown, Clock, History, Moon, Play, Shield } from 'lucide-react';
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
  updateState: { status: string; percent: number };
  onPatchPrefs: (patch: Partial<SleepPrefs>) => void;
  onTestAlarm: () => void;
  onClearHistory: () => void;
  onDownloadApk: () => void;
  onCheckUpdates: () => void;
}

type SectionKey = 'alarms' | 'guard' | 'nightstand' | 'sleep' | 'history';

function Section({
  icon,
  title,
  summary,
  open,
  onToggle,
  children
}: {
  icon: ReactNode;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-white/10 bg-[#14151e]/75 backdrop-blur-xl">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-3.5 text-left active:bg-white/[0.04]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[#c8a2e8]">{icon}</span>
          <span className="text-[13px] font-semibold text-[#f3f4f8]">{title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[11px] text-[#84899e]">{summary}</span>
          <ChevronDown
            className={`h-4 w-4 text-[#84899e] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>
      {open && (
        <div className="animate-tab border-t border-white/[0.06] px-3.5 pb-3.5 pt-2.5">{children}</div>
      )}
    </div>
  );
}

export function SettingsTab({
  t,
  prefs,
  history,
  nativeApp,
  nightPerms,
  apkUpdate,
  updateState,
  onPatchPrefs,
  onTestAlarm,
  onClearHistory,
  onDownloadApk,
  onCheckUpdates
}: Props) {
  const [openKey, setOpenKey] = useState<SectionKey | null>('alarms');
  const [nativeToneName, setNativeToneName] = useState(
    () => window.LunaAndroid?.getAlarmToneTitle?.() || 'Device default'
  );
  const toggleSection = (key: SectionKey) => setOpenKey((cur) => (cur === key ? null : key));

  const openTonePicker = () => {
    window.__lunaTonePicked = (title: string) => setNativeToneName(title);
    window.LunaAndroid?.pickAlarmTone?.();
  };

  const recentChart = history.slice(0, 7).reverse();
  const avgSleepMins = recentChart.length
    ? Math.round(recentChart.reduce((acc, s) => acc + (s.mins || 450), 0) / recentChart.length)
    : 0;

  return (
    <main className="animate-tab flex flex-col gap-2.5">
      {/* 1. Alarms */}
      <Section
        icon={<AlarmClock className="h-4 w-4" />}
        title={t.heavySleeper}
        summary={prefs.alarmCount === 1 ? '1x' : `${prefs.alarmCount}x · ${prefs.alarmGap}m`}
        open={openKey === 'alarms'}
        onToggle={() => toggleSection('alarms')}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#84899e]">{t.alarmsToSet}</span>
              <strong className="text-white tabular-nums">{prefs.alarmCount}x</strong>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={prefs.alarmCount}
              onChange={(e) => onPatchPrefs({ alarmCount: Number(e.target.value) })}
              className="w-full accent-[#c8a2e8]"
            />
          </div>

          {prefs.alarmCount > 1 && (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#84899e]">{t.spacing}</span>
                  <strong className="text-white tabular-nums">{t.minShort(prefs.alarmGap)}</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={prefs.alarmGap}
                  onChange={(e) => onPatchPrefs({ alarmGap: Number(e.target.value) })}
                  className="w-full accent-[#c8a2e8]"
                />
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[11px] text-[#9ea3b8] tabular-nums">
                {Array.from({ length: Math.min(prefs.alarmCount, 6) }, (_, i) => {
                  const d = new Date();
                  d.setHours(7, 30 + i * prefs.alarmGap, 0, 0);
                  return fmtHM(d);
                }).join(', ')}
                {prefs.alarmCount > 6 ? `, +${prefs.alarmCount - 6}` : ''}
              </div>
            </>
          )}

          {nativeApp && (
            <button
              type="button"
              onClick={openTonePicker}
              className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-[#f3f4f8] active:opacity-80"
            >
              <span className="text-[#84899e]">Alarm ringtone</span>
              <span className="font-semibold text-[#dcc8f5]">{nativeToneName}</span>
            </button>
          )}
        </div>
      </Section>

      {/* 2. Auto-Guard */}
      <Section
        icon={<Shield className="h-4 w-4" />}
        title="Auto-Guard"
        summary={prefs.guardEnabled ? `${prefs.guardStartTime} · ${fmtDur(prefs.guardIdleMins)}` : 'Off'}
        open={openKey === 'guard'}
        onToggle={() => toggleSection('guard')}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-[13px]">
            <div>
              <div>Auto-set if forgotten</div>
              <div className="text-[11px] text-[#84899e]">On charger + screen off</div>
            </div>
            <Toggle
              checked={prefs.guardEnabled}
              onChange={() => onPatchPrefs({ guardEnabled: !prefs.guardEnabled })}
            />
          </div>

          <div className="flex items-center justify-between text-[13px]">
            <div>
              <div>Bedtime reminder</div>
              <div className="text-[11px] text-[#84899e]">Silent ping if no alarm set</div>
            </div>
            <Toggle
              checked={prefs.reminderEnabled}
              onChange={() => onPatchPrefs({ reminderEnabled: !prefs.reminderEnabled })}
            />
          </div>

          {(prefs.guardEnabled || prefs.reminderEnabled) && (
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[13px]">
              <span className="text-[#84899e]">Start checking after</span>
              <input
                type="time"
                value={prefs.guardStartTime || '23:00'}
                onChange={(e) => onPatchPrefs({ guardStartTime: e.target.value || '23:00' })}
                className="rounded-[10px] border border-white/10 bg-white/[0.07] px-2.5 py-1 text-sm font-semibold text-white outline-none focus:border-[#c8a2e8]"
              />
            </div>
          )}

          {prefs.guardEnabled && (
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#84899e]">Screen-off wait</span>
                <strong className="text-white tabular-nums">{fmtDur(prefs.guardIdleMins)}</strong>
              </div>
              <input
                type="range"
                min={15}
                max={240}
                step={15}
                value={prefs.guardIdleMins}
                onChange={(e) => onPatchPrefs({ guardIdleMins: Number(e.target.value) })}
                className="w-full accent-[#c8a2e8]"
              />
            </div>
          )}
        </div>
      </Section>

      {/* 3. OLED Nightstand */}
      <Section
        icon={<Moon className="h-4 w-4" />}
        title="OLED Nightstand"
        summary={prefs.nightOledStyle}
        open={openKey === 'nightstand'}
        onToggle={() => toggleSection('nightstand')}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-[13px]">
            <div className="pr-2">
              <div>Silence notifications</div>
              <div className="text-[11px] text-[#84899e]">Calls &amp; alarms still ring</div>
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

          <div className="grid grid-cols-4 gap-1.5 border-t border-white/[0.06] pt-3">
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
                className={`rounded-xl border py-1.5 text-xs font-semibold transition ${prefs.nightOledStyle === id
                  ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/25 text-white'
                  : 'border-white/10 bg-white/[0.04] text-[#84899e]'
                  }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.06] pt-3">
            <select
              value={prefs.tone}
              onChange={(e) => onPatchPrefs({ tone: e.target.value as AlarmTone })}
              className="flex-1 rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-2 text-xs text-white outline-none"
            >
              <option value="chimes">{t.toneChimes}</option>
              <option value="pulse">{t.tonePulse}</option>
              <option value="radar">{t.toneRadar}</option>
            </select>
            <button
              type="button"
              onClick={onTestAlarm}
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.06] text-white active:bg-white/15"
              aria-label={t.testSound}
            >
              <Play className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Section>

      {/* 4. Sleep & Language */}
      <Section
        icon={<Clock className="h-4 w-4" />}
        title={t.sleepSettings}
        summary={`${prefs.cycleLen}m · +${prefs.latency}m`}
        open={openKey === 'sleep'}
        onToggle={() => toggleSection('sleep')}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#84899e]">{t.fallAsleepTime}</span>
              <strong className="text-white tabular-nums">{t.minShort(prefs.latency)}</strong>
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

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#84899e]">{t.cycleLength}</span>
              <strong className="text-white tabular-nums">{t.minShort(prefs.cycleLen)}</strong>
            </div>
            <input
              type="range"
              min={75}
              max={105}
              value={prefs.cycleLen}
              onChange={(e) => onPatchPrefs({ cycleLen: Number(e.target.value) })}
              className="w-full accent-[#c8a2e8]"
            />
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
            <span className="text-[#84899e]">{t.language}</span>
            <select
              value={prefs.lang}
              onChange={(e) => onPatchPrefs({ lang: e.target.value as LangSetting })}
              className="rounded-[10px] border border-white/10 bg-[#12131c] px-2.5 py-1.5 text-xs text-white outline-none"
            >
              {(Object.keys(LANG_NAMES) as LangSetting[]).map((code) => (
                <option key={code} value={code}>
                  {LANG_NAMES[code]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Section>

      {/* 5. History */}
      <Section
        icon={<History className="h-4 w-4" />}
        title={t.history}
        summary={avgSleepMins > 0 ? `avg ${fmtDur(avgSleepMins)}` : `${history.length}`}
        open={openKey === 'history'}
        onToggle={() => toggleSection('history')}
      >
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
                <div key={i} className="flex justify-between py-1.5 text-xs text-[#84899e]">
                  <span>
                    {h.date} &middot; {h.info}
                  </span>
                  <strong className="text-[#f3f4f8] tabular-nums">{h.wake}</strong>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              className="mt-2.5 w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs text-[#84899e] active:bg-white/10"
            >
              {t.clear}
            </button>
          </>
        )}
      </Section>

      {nativeApp && (
        <div className="rounded-[18px] border border-white/10 bg-[#14151e]/75 px-3.5 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.34)] backdrop-blur-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-medium text-[#f3f4f8]">Auto-update</div>
              <div className="text-[11px] text-[#84899e]">Download new versions automatically</div>
            </div>
            <Toggle checked={prefs.autoUpdate} onChange={() => onPatchPrefs({ autoUpdate: !prefs.autoUpdate })} />
          </div>
          <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] text-[#84899e]">
            <span>luna v{apkUpdate?.current || window.LunaAndroid?.getAppVersion?.() || '2.1.0'}</span>
            {apkUpdate?.hasUpdate ? (
              <button
                type="button"
                disabled={updateState.status === 'downloading'}
                onClick={onDownloadApk}
                className="font-semibold text-[#dcc8f5]"
              >
                {updateState.status === 'downloading'
                  ? `Downloading ${updateState.percent}%`
                  : `Update to v${apkUpdate.latest}`}
              </button>
            ) : (
              <button
                type="button"
                onClick={onCheckUpdates}
                className="font-medium text-[#cfd4e6] active:text-white"
              >
                Check for updates
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
