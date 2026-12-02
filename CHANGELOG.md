# Changelog

## [2.4.0] - 2026-12-02
- Persist armed alarms and re-arm automatically on reboot, app update, and time/timezone changes.
- Fix snooze so it uses a dedicated slot and keeps remaining backup alarms intact.
- Isolate test alarms to their own slot so testing never cancels real alarms.
- Auto-snooze after 3 minutes of unattended ringing (up to 3 times) and close the alarm screen automatically when stopped.
- Add native 30-second gradual volume ramp for non-final alarms.
- Add battery optimization and low alarm volume warning banners.
- Add repeating weekday/weekend schedule, home screen widget, optional math keypad dismiss challenge on the final alarm, and planned vs actual wake history.
- Mirror web settings and history into native preferences to prepare for offline-bundled assets.
- Complete 5-language localization across the Hero Clock, Settings, banners, and toasts; hide web-only tone options in the Android app.
- Unify versioning in `package.json`, switch to versioned GitHub Releases, add Vitest unit tests, and add CI checks.

## [2.3.1] - 2026-12-02
- Remove `requestDismissKeyguard` so alarms appear directly over the lockscreen without asking to unlock.

## [2.3.0] - 2026-12-02
- Restore `USE_FULL_SCREEN_INTENT` on the fixed launch order and remove unused legacy files and permissions.
