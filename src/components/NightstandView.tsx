import { useEffect, useRef, useState } from 'react';
import { BellOff, EyeOff, Moon, Plus, Volume2, X } from 'lucide-react';
import { fmtDur, type NightNotif, type OledStyle } from '../lib/sleep';
import type { Strings } from '../lib/i18n';

interface Props {
  t: Strings;
  nowText: string;
  alarmText: string;
  remainingMins: number;
  initialStyle: OledStyle;
  dndActive: boolean;
  showNotifs: boolean;
  notifs: NightNotif[];
  noiseOn: boolean;
  onStyleChange: (style: OledStyle) => void;
  onToggleNoise: () => void;
  onShift10: () => void;
  onCancel: () => void;
}

const STYLES: OledStyle[] = ['soft', 'dim', 'red', 'blackout'];
const STYLE_LABEL: Record<OledStyle, string> = {
  soft: 'Soft',
  dim: 'Dim',
  red: 'Red',
  blackout: 'Black'
};

export function NightstandView({
  t,
  nowText,
  alarmText,
  remainingMins,
  initialStyle,
  dndActive,
  showNotifs,
  notifs,
  noiseOn,
  onStyleChange,
  onToggleNoise,
  onShift10,
  onCancel
}: Props) {
  const [style, setStyle] = useState<OledStyle>(initialStyle);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const hideTimer = useRef<number | null>(null);

  // Subtle OLED burn-in pixel shift every 60s
  useEffect(() => {
    const id = window.setInterval(() => {
      setShift({
        x: Math.round((Math.random() - 0.5) * 18),
        y: Math.round((Math.random() - 0.5) * 18)
      });
    }, 60000);
    return () => clearInterval(id);
  }, []);

  // Sync hardware screen brightness to OLED style
  useEffect(() => {
    const level =
      style === 'blackout'
        ? controlsVisible
          ? 0.04
          : 0.01
        : style === 'soft'
          ? 0.16
          : style === 'red'
            ? 0.06
            : 0.04;
    window.LunaAndroid?.setScreenBrightness?.(level);
  }, [style, controlsVisible]);

  const revealBriefly = () => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), 4500);
  };

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  const cycleStyle = () => {
    const next = STYLES[(STYLES.indexOf(style) + 1) % STYLES.length];
    setStyle(next);
    onStyleChange(next);
    revealBriefly();
  };

  const isBlackedOut = style === 'blackout' && !controlsVisible;
  const isRed = style === 'red';
  const clockOpacity = isBlackedOut ? 0 : style === 'soft' ? 0.88 : style === 'red' ? 0.62 : 0.34;
  const clockColor = isRed ? '#c93a3a' : '#eef1f8';
  const subColor = isRed ? '#7a2525' : '#6c7288';

  return (
    <div
      onClick={revealBriefly}
      className="fixed inset-0 z-50 flex select-none flex-col items-center justify-center bg-black px-6 text-center"
    >
      {/* Pure OLED Centerpiece: Clock + subtle alarm + silent notifications */}
      <div
        className="flex flex-col items-center transition-all duration-700"
        style={{
          opacity: clockOpacity,
          transform: `translate(${shift.x}px, ${shift.y}px)`
        }}
      >
        <div
          className="text-[84px] font-extralight tracking-[-0.04em] tabular-nums leading-none"
          style={{ color: clockColor }}
        >
          {nowText}
        </div>

        <div
          className="mt-3 flex items-center gap-2 text-xs font-medium tracking-wide tabular-nums"
          style={{ color: subColor }}
        >
          <span>{alarmText}</span>
          <span>&middot;</span>
          <span>{fmtDur(Math.max(0, remainingMins))}</span>
          {dndActive && <BellOff className="h-3 w-3 opacity-80" />}
        </div>

        {showNotifs && notifs.length > 0 && (
          <div className="mt-7 flex w-full max-w-[280px] flex-col gap-1.5">
            {notifs.slice(0, 2).map((n) => (
              <div
                key={n.key}
                className="flex items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-left text-[11px]"
                style={{
                  borderColor: isRed ? 'rgba(201,58,58,0.2)' : 'rgba(255,255,255,0.08)',
                  backgroundColor: isRed ? 'rgba(201,58,58,0.06)' : 'rgba(255,255,255,0.035)',
                  color: isRed ? '#b33b3b' : '#b4bacd'
                }}
              >
                <span className="truncate">
                  <strong className="font-semibold opacity-90">{n.app}</strong>
                  <span className="opacity-70"> &middot; {n.title}</span>
                </span>
                <span className="shrink-0 text-[10px] opacity-55 tabular-nums">{n.time}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Auto-hiding minimal dock (hidden until tap!) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed bottom-[calc(24px+env(safe-area-inset-bottom))] left-1/2 flex w-[calc(100%-36px)] max-w-[360px] -translate-x-1/2 items-center justify-between gap-1.5 rounded-2xl border border-white/10 bg-[#0d0e14]/90 p-1.5 backdrop-blur-xl transition-all duration-300 ${
          controlsVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={cycleStyle}
          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/[0.06] py-2.5 text-[11px] font-semibold text-slate-200 active:bg-white/12"
        >
          {style === 'blackout' ? <EyeOff className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {STYLE_LABEL[style]}
        </button>

        <button
          type="button"
          onClick={() => {
            onToggleNoise();
            revealBriefly();
          }}
          className={`flex flex-1 items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold ${
            noiseOn ? 'bg-[#c8a2e8]/25 text-white' : 'bg-white/[0.06] text-slate-300'
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" />
          Noise
        </button>

        <button
          type="button"
          onClick={() => {
            onShift10();
            revealBriefly();
          }}
          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/[0.06] py-2.5 text-[11px] font-semibold text-slate-300 active:bg-white/12"
        >
          <Plus className="h-3.5 w-3.5" />
          10m
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="flex items-center justify-center rounded-xl bg-red-500/15 px-3 py-2.5 text-[11px] font-semibold text-red-300 active:bg-red-500/25"
          aria-label={t.cancel}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
