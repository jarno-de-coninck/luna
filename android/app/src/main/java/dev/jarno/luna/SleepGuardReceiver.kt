package dev.jarno.luna

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import java.util.Calendar

class SleepGuardReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_GUARD_CHECK = "dev.jarno.luna.ACTION_GUARD_CHECK"
        const val ACTION_AUTO_ALARM_RING = "dev.jarno.luna.ACTION_AUTO_ALARM_RING"
        const val ACTION_CANCEL_AUTO_ALARM = "dev.jarno.luna.ACTION_CANCEL_AUTO_ALARM"
        const val ACTION_QUICK_SET_OPTIMAL = "dev.jarno.luna.ACTION_QUICK_SET_OPTIMAL"
        const val ACTION_SKIP_TONIGHT = "dev.jarno.luna.ACTION_SKIP_TONIGHT"

        const val CHANNEL_GUARD = "luna_guard_channel"
        const val CHANNEL_ALARM = "luna_alarm_channel"
        private const val REQ_GUARD_CHECK = 4001
        private const val REQ_ALARM_BASE = 5000
        private const val NOTIF_REMINDER_ID = 7001
        private const val NOTIF_AUTO_SET_ID = 7002
        const val NOTIF_RINGING_ID = 7003

        fun ensureChannels(ctx: Context) {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CHANNEL_GUARD) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_GUARD, "Sleep Guard", NotificationManager.IMPORTANCE_DEFAULT).apply {
                        description = "Bedtime reminders and automatic backup alarm notices"
                    }
                )
            }
            if (nm.getNotificationChannel(CHANNEL_ALARM) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_ALARM, "Auto Alarms", NotificationManager.IMPORTANCE_HIGH).apply {
                        description = "Automatic wake-up alarms set when you fall asleep on charger"
                        setBypassDnd(true)
                        enableVibration(true)
                    }
                )
            }
        }

        fun scheduleNextGuardCheck(ctx: Context, delayMs: Long? = null) {
            val cfg = GuardPrefs.loadConfig(ctx)
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(
                ctx,
                REQ_GUARD_CHECK,
                Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_GUARD_CHECK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            am.cancel(pi)

            if (!cfg.guardEnabled && !cfg.reminderEnabled) return

            val triggerAt = delayMs?.let { System.currentTimeMillis() + it } ?: computeNextWindowStart(cfg.startHour)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                }
            } catch (_: SecurityException) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            }
        }

        private fun computeNextWindowStart(startHour: Int): Long {
            val now = Calendar.getInstance()
            val hr = now.get(Calendar.HOUR_OF_DAY)
            // Already inside night window (startHour..23 or 0..6) -> check in 10 minutes
            if (hr >= startHour || hr < 7) {
                return System.currentTimeMillis() + 10L * 60_000L
            }
            val next = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, startHour)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (timeInMillis <= System.currentTimeMillis()) {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
            }
            return next.timeInMillis
        }

        fun scheduleAutoAlarms(ctx: Context, baseWakeMs: Long, cycles: Int, cfg: GuardConfig) {
            cancelAllAutoAlarms(ctx, clearFlags = false)
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val total = cfg.alarmCount.coerceIn(1, 7)

            for (i in 0 until total) {
                val triggerMs = baseWakeMs + i * cfg.alarmGap * 60_000L
                val timeStr = GuardPrefs.formatHM(triggerMs)
                val ringIntent = Intent(ctx, SleepGuardReceiver::class.java).apply {
                    action = ACTION_AUTO_ALARM_RING
                    putExtra("time", timeStr)
                    putExtra("cycles", cycles)
                    putExtra("index", i + 1)
                    putExtra("total", total)
                }
                val alarmPi = PendingIntent.getBroadcast(
                    ctx,
                    REQ_ALARM_BASE + i,
                    ringIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val showPi = PendingIntent.getActivity(
                    ctx,
                    REQ_ALARM_BASE + i,
                    Intent(ctx, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                try {
                    am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerMs, showPi), alarmPi)
                } catch (_: SecurityException) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, alarmPi)
                }
            }

            val firstStr = GuardPrefs.formatHM(baseWakeMs)
            GuardPrefs.markAlarmSetTonight(ctx)
            GuardPrefs.saveAutoAlarmInfo(ctx, firstStr, cycles, total)
            postAutoSetNotification(ctx, firstStr, cycles, total)
        }

        fun scheduleBackupTimestamps(ctx: Context, timestamps: List<Long>, cycles: Int) {
            cancelAllAutoAlarms(ctx, clearFlags = false)
            if (timestamps.isEmpty()) return
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val total = timestamps.size.coerceAtMost(10)

            for (i in 0 until total) {
                val triggerMs = timestamps[i]
                val timeStr = GuardPrefs.formatHM(triggerMs)
                val ringIntent = Intent(ctx, SleepGuardReceiver::class.java).apply {
                    action = ACTION_AUTO_ALARM_RING
                    putExtra("time", timeStr)
                    putExtra("cycles", cycles)
                    putExtra("index", i + 2)
                    putExtra("total", total + 1)
                }
                val alarmPi = PendingIntent.getBroadcast(
                    ctx,
                    REQ_ALARM_BASE + i,
                    ringIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val showPi = PendingIntent.getActivity(
                    ctx,
                    REQ_ALARM_BASE + i,
                    Intent(ctx, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                try {
                    am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerMs, showPi), alarmPi)
                } catch (_: SecurityException) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, alarmPi)
                }
            }

            val firstStr = GuardPrefs.formatHM(timestamps.first())
            val lastStr = GuardPrefs.formatHM(timestamps.last())
            val rangeStr = if (total > 1) "$firstStr - $lastStr" else firstStr
            GuardPrefs.markAlarmSetTonight(ctx)
            GuardPrefs.saveAutoAlarmInfo(ctx, rangeStr, cycles, total)
            postBackupScheduledNotification(ctx, rangeStr, total)
        }

        private fun postBackupScheduledNotification(ctx: Context, rangeStr: String, count: Int) {
            ensureChannels(ctx)
            val openPi = PendingIntent.getActivity(
                ctx, 25, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val cancelPi = PendingIntent.getBroadcast(
                ctx, 26, Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_CANCEL_AUTO_ALARM),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val title = if (count > 1) "$count backup alarms armed" else "1 backup alarm armed"
            val notif = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle(title)
                .setContentText("$rangeStr · Tap Cancel once you're awake")
                .setContentIntent(openPi)
                .setSilent(true)
                .addAction(0, "Cancel backups", cancelPi)
                .build()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_AUTO_SET_ID, notif)
        }

        fun cancelAllAutoAlarms(ctx: Context, clearFlags: Boolean = true) {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            for (i in 0 until 12) {
                val pi = PendingIntent.getBroadcast(
                    ctx,
                    REQ_ALARM_BASE + i,
                    Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_AUTO_ALARM_RING),
                    PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
                )
                if (pi != null) {
                    am.cancel(pi)
                    pi.cancel()
                }
            }
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(NOTIF_AUTO_SET_ID)
            nm.cancel(NOTIF_RINGING_ID)
            if (clearFlags) {
                GuardPrefs.clearAlarmSetTonight(ctx)
                scheduleNextGuardCheck(ctx)
            }
        }

        fun postReminderNotification(ctx: Context, cfg: GuardConfig) {
            ensureChannels(ctx)
            val opt = GuardPrefs.computeOptimalWake(System.currentTimeMillis(), cfg)
            val openPi = PendingIntent.getActivity(
                ctx, 11, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val quickSetPi = PendingIntent.getBroadcast(
                ctx, 12, Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_QUICK_SET_OPTIMAL),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val skipPi = PendingIntent.getBroadcast(
                ctx, 13, Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_SKIP_TONIGHT),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notif = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("No alarm set yet")
                .setContentText("Sleep now for ${opt.cycles} cycles (wake ${opt.formatted})")
                .setContentIntent(openPi)
                .setSilent(true)
                .setAutoCancel(true)
                .addAction(0, "Set ${opt.formatted}", quickSetPi)
                .addAction(0, "Skip tonight", skipPi)
                .build()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_REMINDER_ID, notif)
        }

        private fun postAutoSetNotification(ctx: Context, firstTime: String, cycles: Int, total: Int) {
            ensureChannels(ctx)
            val openPi = PendingIntent.getActivity(
                ctx, 21, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val cancelPi = PendingIntent.getBroadcast(
                ctx, 22, Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_CANCEL_AUTO_ALARM),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val countNote = if (total > 1) "$total alarms from $firstTime" else "Alarm set for $firstTime"
            val notif = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle("luna auto-alarm active")
                .setContentText("$countNote ($cycles cycles)")
                .setContentIntent(openPi)
                .setOngoing(false)
                .addAction(0, "Cancel", cancelPi)
                .build()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_AUTO_SET_ID, notif)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                scheduleNextGuardCheck(context)
            }

            ACTION_CANCEL_AUTO_ALARM -> {
                cancelAllAutoAlarms(context, clearFlags = true)
            }

            ACTION_SKIP_TONIGHT -> {
                GuardPrefs.markAlarmSetTonight(context)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_REMINDER_ID)
            }

            ACTION_QUICK_SET_OPTIMAL -> {
                val cfg = GuardPrefs.loadConfig(context)
                val opt = GuardPrefs.computeOptimalWake(System.currentTimeMillis(), cfg)
                scheduleAutoAlarms(context, opt.wakeMs, opt.cycles, cfg)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_REMINDER_ID)
            }

            ACTION_AUTO_ALARM_RING -> {
                val timeStr = intent.getStringExtra("time") ?: GuardPrefs.formatHM(System.currentTimeMillis())
                val cycles = intent.getIntExtra("cycles", 5)
                val idx = intent.getIntExtra("index", 1)
                val total = intent.getIntExtra("total", 1)
                launchFullScreenAlarm(context, timeStr, cycles, idx, total)
            }

            ACTION_GUARD_CHECK -> {
                handleGuardCheck(context)
            }
        }
    }

    private fun handleGuardCheck(ctx: Context) {
        val cfg = GuardPrefs.loadConfig(ctx)
        if (!cfg.guardEnabled && !cfg.reminderEnabled) return

        val now = System.currentTimeMillis()
        val cal = Calendar.getInstance()
        val hr = cal.get(Calendar.HOUR_OF_DAY)
        val inNightWindow = hr >= cfg.startHour || hr < 7

        if (!inNightWindow || GuardPrefs.isAlarmSetTonight(ctx)) {
            GuardPrefs.setIdleStartMs(ctx, 0L)
            scheduleNextGuardCheck(ctx, null)
            return
        }

        // Send 1 gentle bedtime reminder at start of night window if enabled
        if (cfg.reminderEnabled && !GuardPrefs.wasRemindedTonight(ctx)) {
            GuardPrefs.markRemindedTonight(ctx)
            postReminderNotification(ctx, cfg)
        }

        if (!cfg.guardEnabled) {
            scheduleNextGuardCheck(ctx, null)
            return
        }

        val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
        val screenOff = !pm.isInteractive
        val batteryIntent = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val plugged = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val isCharging = plugged != 0

        if (isCharging && screenOff) {
            val idleStart = GuardPrefs.getIdleStartMs(ctx)
            if (idleStart == 0L) {
                GuardPrefs.setIdleStartMs(ctx, now)
                scheduleNextGuardCheck(ctx, 10L * 60_000L)
            } else if (now - idleStart >= cfg.idleMins * 60_000L) {
                // Phone stayed locked on the charger past idle threshold -> auto-arm optimal cycles!
                val opt = GuardPrefs.computeOptimalWake(idleStart, cfg)
                scheduleAutoAlarms(ctx, opt.wakeMs, opt.cycles, cfg)
            } else {
                scheduleNextGuardCheck(ctx, 10L * 60_000L)
            }
        } else {
            // User is actively using the phone or unplugged -> reset idle timer
            GuardPrefs.setIdleStartMs(ctx, 0L)
            scheduleNextGuardCheck(ctx, 10L * 60_000L)
        }
    }

    private fun launchFullScreenAlarm(ctx: Context, timeStr: String, cycles: Int, idx: Int, total: Int) {
        ensureChannels(ctx)
        val actIntent = Intent(ctx, AlarmRingActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("time", timeStr)
            putExtra("cycles", cycles)
            putExtra("index", idx)
            putExtra("total", total)
        }
        val fullScreenPi = PendingIntent.getActivity(
            ctx, 88, actIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val subtitle = if (total > 1) "Alarm $idx/$total · $cycles cycles" else "$cycles sleep cycles complete"
        val notif = NotificationCompat.Builder(ctx, CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle("Wake up · $timeStr")
            .setContentText(subtitle)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(fullScreenPi, true)
            .setAutoCancel(true)
            .build()

        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIF_RINGING_ID, notif)
        runCatching { ctx.startActivity(actIntent) }
    }
}
