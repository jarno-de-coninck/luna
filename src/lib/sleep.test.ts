import { describe, expect, it } from 'vitest';
import {
  buildAlarmTimestamps,
  compareSemver,
  computeBedtimes,
  fmtHM,
  getDefaultPrefs,
  nextOccurrenceMs
} from './sleep';
import { TRANSLATIONS } from './i18n';

describe('buildAlarmTimestamps', () => {
  it('returns single timestamp for count=1 and caps to deadline', () => {
    const base = new Date(2026, 0, 10, 7, 30, 0, 0).getTime();
    expect(buildAlarmTimestamps(base, 1, 3)).toEqual([base]);

    const cap = new Date(2026, 0, 10, 7, 20, 0, 0).getTime();
    expect(buildAlarmTimestamps(base, 1, 3, cap)).toEqual([cap]);
  });

  it('spaces multiple alarms evenly when within deadline', () => {
    const base = new Date(2026, 0, 10, 7, 18, 0, 0).getTime();
    const cap = new Date(2026, 0, 10, 7, 30, 0, 0).getTime();
    const res = buildAlarmTimestamps(base, 5, 3, cap).map((ms) => fmtHM(new Date(ms)));
    expect(res).toEqual(['07:18', '07:21', '07:24', '07:27', '07:30']);
  });

  it('clamps and deduplicates timestamps when compressed before deadline', () => {
    const base = new Date(2026, 0, 10, 7, 29, 0, 0).getTime();
    const cap = new Date(2026, 0, 10, 7, 30, 0, 0).getTime();
    const res = buildAlarmTimestamps(base, 5, 3, cap);
    expect(res[res.length - 1]).toBeLessThanOrEqual(cap);
    const uniqueHms = new Set(res.map((ms) => fmtHM(new Date(ms))));
    expect(uniqueHms.size).toBe(res.length);
  });
});

describe('nextOccurrenceMs', () => {
  it('picks today when target time is still ahead', () => {
    const now = new Date(2026, 0, 10, 6, 0, 0, 0).getTime();
    const next = new Date(nextOccurrenceMs(now, '07:30', 15));
    expect(next.getDate()).toBe(10);
    expect(fmtHM(next)).toBe('07:30');
  });

  it('rolls over to tomorrow when target time is in the past or too close', () => {
    const now = new Date(2026, 0, 10, 22, 0, 0, 0).getTime();
    const next = new Date(nextOccurrenceMs(now, '07:30', 15));
    expect(next.getDate()).toBe(11);
    expect(fmtHM(next)).toBe('07:30');
  });
});

describe('computeBedtimes', () => {
  it('computes 4 cycle options with accurate passed flags and relative text', () => {
    const now = new Date(2026, 0, 10, 23, 0, 0, 0).getTime();
    const prefs = { ...getDefaultPrefs(), alarmCount: 5, alarmGap: 3, latency: 15, cycleLen: 90 };
    // Final wake 07:30 -> alarm #1 at 07:18 -> 5 cycles (7h30m) + 15m latency = 23:33
    const opts = computeBedtimes(now, '07:30', prefs, TRANSLATIONS.en);
    expect(opts).toHaveLength(4);

    const opt6 = opts.find((o) => o.cycles === 6)!;
    const opt5 = opts.find((o) => o.cycles === 5)!;
    expect(opt5.time).toBe('23:33');
    expect(opt5.passed).toBe(false);
    expect(opt5.relativeText).toBe('in 33m');
    expect(opt6.time).toBe('22:03');
    expect(opt6.passed).toBe(true);
    expect(opt6.relativeText).toContain('ago');
  });
});

describe('compareSemver', () => {
  it('orders semantic versions correctly', () => {
    expect(compareSemver('2.4.0', '2.3.1')).toBeGreaterThan(0);
    expect(compareSemver('2.4.0', '2.4.0')).toBe(0);
    expect(compareSemver('2.3.9', '2.4.0')).toBeLessThan(0);
  });
});
