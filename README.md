# luna

Sleep cycle wake-up planner and native Android alarm app.

## Download

- **Android APK (latest):** [luna.apk](https://github.com/jarno-de-coninck/luna/releases/latest/download/luna.apk)
- **Web app:** https://jarno-de-coninck.github.io/luna/

## Features

- **Hero Clock UI:** Set your target wake time, compare 6h (Short), 7h 30m (Ideal), and 9h (Long) sleep cycles, or switch to Sleep Now mode.
- **Native Backup Alarms:** Arm 1 to 10 staggered alarms via Android `AlarmManager.setAlarmClock`, with automatic re-arming across phone reboots and time changes.
- **Heavy Sleeper Safety:** Aggressive final alarm with optional 2-second hold or math keypad challenge, auto-snooze if unattended, gradual 30s volume ramp, and a one-tap popup notification to cancel remaining backups once awake.
- **Repeating Schedule & Auto-Guard:** Optional weekday/weekend repeating alarms, plus Auto-Guard to arm an optimal sleep cycle if you fall asleep on the charger without setting an alarm.
- **OLED Nightstand & Widget:** Anti-burn-in OLED clock (Soft, Dim, Red, Blackout), calls-only DND, brown noise, Quick Settings tile, and home screen widget.
- **In-App Auto-Updater:** Checks GitHub Releases and installs signed APK updates in place.
- **Languages:** Auto (device), English, Nederlands, Deutsch, Français, Español.

## Android Permissions

- `USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM`: Trigger alarms at the exact minute out of Doze mode.
- `USE_FULL_SCREEN_INTENT` / `TURN_SCREEN_ON`: Show the alarm screen directly over the lockscreen on Android 14/15.
- `POST_NOTIFICATIONS`: Show ringing controls, armed alarm notices, and bedtime reminders.
- `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`: Prevent OEM background killers from freezing luna overnight.
- `ACCESS_NOTIFICATION_POLICY`: Optional calls-only DND during OLED Nightstand mode.
- `REQUEST_INSTALL_PACKAGES`: Optional in-app self-updates from GitHub Releases.

## Architecture

- **Web UI (`src/`):** React 19, TypeScript, Vite, Tailwind CSS v4, Vitest.
- **Android Wrapper (`android/`):** Kotlin `WebView` hosting the UI with the `LunaAndroid` JavaScript bridge, native `SleepGuardReceiver` (`AlarmManager`), foreground `AlarmPlaybackService` (`MediaPlayer` on `USAGE_ALARM`), lockscreen `AlarmRingActivity`, `LunaWidgetProvider`, `LunaTileService`, and `AppUpdater`.
- **Versioning:** `package.json` is the single version source; `android/app/build.gradle.kts` reads `versionName` and computes `versionCode` from it.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

## Releases

Bump `"version"` in `package.json`, add a section to `CHANGELOG.md`, and push to `main`. GitHub Actions builds and signs `luna.apk` using the repository release keystore secrets and publishes a versioned release `vX.Y.Z`.
