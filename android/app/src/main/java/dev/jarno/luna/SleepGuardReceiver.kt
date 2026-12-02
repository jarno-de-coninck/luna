package dev.jarno.luna

import android.app.AlarmManager
import android.app.Notification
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
        const val ACTION_SCHEDULE_CHECK = "dev.jarno.luna.ACTION_SCHEDULE_CHECK"
        const val ACTION_AUTO_ALARM_RING = "dev.jarno.luna.ACTION_AUTO_ALARM_RING"
        const val ACTION_CANCEL_AUTO_ALARM = "dev.jarno.luna.ACTION_CANCEL_AUTO_ALARM"
        const val ACTION_QUICK_SET_OPTIMAL = "dev.jarno.luna.ACTION_QUICK_SET_OPTIMAL"
        const val ACTION_SKIP_TONIGHT = "dev.jarno.luna.ACTION_SKIP_TONIGHT"
        const val ACTION_TEST_5S = "dev.jarno.luna.ACTION_TEST_5S"
        const val ACTION_DISMISS_RING = "dev.jarno.luna.ACTION_DISMISS_RING"
        const val ACTION_SNOOZE_RING = "dev.jarno.luna.ACTION_SNOOZE_RING"

        const val CHANNEL_GUARD = "luna_guard_channel"
        const val CHANNEL_ALARM = "luna_alarm_channel_v2"
        private const val REQ_GUARD_CHECK = 4001
        private const val REQ_SCHEDULE_CHECK = 4002
        private const val REQ_ALARM_BASE = 5000
        const val REQ_SNOOZE = 5900
        const val REQ_TEST = 5950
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
                    NotificationChannel(CHANNEL_ALARM, "Alarms", NotificationManager.IMPORTANCE_HIGH).apply {
                        description = "Wake-up alarms"
                        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                        setBypassDnd(true)
                        setSound(null, null)
                        enableVibration(false)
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

        fun scheduleDailyScheduleCheck(ctx: Context) {
            val cfg = GuardPrefs.loadConfig(ctx)
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(
                ctx,
                REQ_SCHEDULE_CHECK,
                Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_SCHEDULE_CHECK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            am.cancel(pi)
            if (!cfg.scheduleOn) return

            val nextNoon = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, 12)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (timeInMillis <= System.currentTimeMillis() + 60_000L) {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
            }.timeInMillis

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextNoon, pi)
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextNoon, pi)
                }
            } catch (_: SecurityException) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextNoon, pi)
            }
        }

        private fun computeNextWindowStart(startHour: Int): Long {
            val now = Calendar.getInstance()
            val hr = now.get(Calendar.HOUR_OF_DAY)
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

        // Single-slot arming helper that never cancels other armed alarms
        fun armOne(
            ctx: Context,
            triggerMs: Long,
            index: Int,
            total: Int,
            cycles: Int,
            reqCode: Int,
            autoSnoozeCount: Int = 0,
            isTest: Boolean = false
        ) {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val timeStr = GuardPrefs.formatHM(triggerMs)
            val ringIntent = Intent(ctx, SleepGuardReceiver::class.java).apply {
                action = ACTION_AUTO_ALARM_RING
                putExtra("time", timeStr)
                putExtra("cycles", cycles)
                putExtra("index", index)
                putExtra("total", total)
                putExtra("reqCode", reqCode)
                putExtra("plannedMs", triggerMs)
                putExtra("autoSnoozeCount", autoSnoozeCount)
                putExtra("isTest", isTest)
            }
            val alarmPi = PendingIntent.getBroadcast(
                ctx,
                reqCode,
                ringIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val showPi = PendingIntent.getActivity(
                ctx,
                reqCode + 200,
                Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            try {
                am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerMs, showPi), alarmPi)
            } catch (_: SecurityException) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, alarmPi)
            }
        }

        fun scheduleAutoAlarms(ctx: Context, baseWakeMs: Long, cycles: Int, cfg: GuardConfig) {
            cancelAllAutoAlarms(ctx, clearFlags = false)
            val total = cfg.alarmCount.coerceIn(1, 10)
            val armed = mutableListOf<ArmedAlarm>()

            for (i in 0 until total) {
                val triggerMs = baseWakeMs + i * cfg.alarmGap * 60_000L
                val reqCode = REQ_ALARM_BASE + i
                armOne(ctx, triggerMs, i + 1, total, cycles, reqCode)
                armed.add(ArmedAlarm(triggerMs, i + 1, total, reqCode))
            }

            val firstStr = GuardPrefs.formatHM(baseWakeMs)
            val lastMs = baseWakeMs + (total - 1) * cfg.alarmGap * 60_000L
            val rangeStr = if (total > 1) "$firstStr - ${GuardPrefs.formatHM(lastMs)}" else firstStr
            GuardPrefs.markAlarmSetTonight(ctx)
            GuardPrefs.saveArmedAlarms(ctx, armed, cycles)
            GuardPrefs.saveAutoAlarmInfo(ctx, rangeStr, cycles, total, lastMs)
            postAutoSetNotification(ctx, firstStr, cycles, total)
            LunaWidgetProvider.updateAll(ctx)
        }

        fun scheduleBackupTimestamps(ctx: Context, timestamps: List<Long>, cycles: Int) {
            cancelAllAutoAlarms(ctx, clearFlags = false)
            if (timestamps.isEmpty()) return
            val total = timestamps.size.coerceAtMost(10)
            val armed = mutableListOf<ArmedAlarm>()

            for (i in 0 until total) {
                val triggerMs = timestamps[i]
                val reqCode = REQ_ALARM_BASE + i
                armOne(ctx, triggerMs, i + 1, total, cycles, reqCode)
                armed.add(ArmedAlarm(triggerMs, i + 1, total, reqCode))
            }

            val firstStr = GuardPrefs.formatHM(timestamps.first())
            val lastMs = timestamps.last()
            val lastStr = GuardPrefs.formatHM(lastMs)
            val rangeStr = if (total > 1) "$firstStr - $lastStr" else firstStr
            GuardPrefs.markAlarmSetTonight(ctx)
            GuardPrefs.saveArmedAlarms(ctx, armed, cycles)
            GuardPrefs.saveAutoAlarmInfo(ctx, rangeStr, cycles, total, lastMs)
            postBackupScheduledNotification(ctx, rangeStr, total)
            LunaWidgetProvider.updateAll(ctx)
        }

        // Snooze uses dedicated REQ_SNOOZE so remaining backup alarms stay intact
        fun scheduleSnooze(
            ctx: Context,
            triggerMs: Long,
            cycles: Int,
            index: Int,
            total: Int,
            autoSnoozeCount: Int = 0
        ) {
            armOne(ctx, triggerMs, index, total, cycles, REQ_SNOOZE, autoSnoozeCount = autoSnoozeCount)
            GuardPrefs.addOrUpdateArmedAlarm(
                ctx,
                ArmedAlarm(triggerMs, index, total, REQ_SNOOZE, autoSnoozeCount),
                cycles
            )
            GuardPrefs.recordSnoozeTonight(ctx)
            val (all, _) = GuardPrefs.loadArmedAlarms(ctx)
            val future = all.filter { it.ms > System.currentTimeMillis() - 60_000L }.sortedBy { it.ms }
            if (future.isNotEmpty()) {
                val firstStr = GuardPrefs.formatHM(future.first().ms)
                val lastStr = GuardPrefs.formatHM(future.last().ms)
                val rangeStr = if (future.size > 1) "$firstStr - $lastStr" else firstStr
                GuardPrefs.saveAutoAlarmInfo(ctx, rangeStr, cycles, future.size, future.last().ms)
            }
            LunaWidgetProvider.updateAll(ctx)
        }

        // Test alarm uses dedicated REQ_TEST and never cancels real armed alarms
        fun scheduleTestAlarm(ctx: Context, delayMs: Long = 5_000L) {
            val triggerMs = System.currentTimeMillis() + delayMs
            armOne(ctx, triggerMs, index = 1, total = 1, cycles = 5, reqCode = REQ_TEST, isTest = true)
        }

        fun rearmPersistedAlarms(ctx: Context) {
            val (alarms, cycles) = GuardPrefs.loadArmedAlarms(ctx)
            val now = System.currentTimeMillis()
            val stillFuture = mutableListOf<ArmedAlarm>()

            for (a in alarms) {
                when {
                    a.ms > now -> {
                        armOne(ctx, a.ms, a.index, a.total, cycles, a.reqCode, a.autoSnoozeCount)
                        stillFuture.add(a)
                    }
                    now - a.ms <= 10L * 60_000L -> {
                        // Missed within 10 minutes during reboot -> fire immediately
                        launchFullScreenAlarm(
                            ctx, GuardPrefs.formatHM(a.ms), cycles, a.index, a.total,
                            a.reqCode, a.ms, a.autoSnoozeCount, isTest = false
                        )
                    }
                }
            }

            if (stillFuture.isEmpty()) {
                GuardPrefs.clearArmedAlarms(ctx)
                GuardPrefs.clearActiveAlarmDisplay(ctx)
            } else {
                GuardPrefs.saveArmedAlarms(ctx, stillFuture, cycles)
                val sorted = stillFuture.sortedBy { it.ms }
                val firstStr = GuardPrefs.formatHM(sorted.first().ms)
                val lastStr = GuardPrefs.formatHM(sorted.last().ms)
                val rangeStr = if (sorted.size > 1) "$firstStr - $lastStr" else firstStr
                GuardPrefs.saveAutoAlarmInfo(ctx, rangeStr, cycles, sorted.size, sorted.last().ms)
            }
            LunaWidgetProvider.updateAll(ctx)
        }

        fun ensureRepeatingScheduleArmed(ctx: Context) {
            val cfg = GuardPrefs.loadConfig(ctx)
            scheduleDailyScheduleCheck(ctx)
            if (!cfg.scheduleOn) return

            val (existing, _) = GuardPrefs.loadArmedAlarms(ctx)
            val now = System.currentTimeMillis()
            if (existing.any { it.ms > now }) return

            val nextWakeMs = GuardPrefs.computeNextScheduledWakeMs(now, cfg)
            val timestamps = GuardPrefs.buildBackupTimestamps(nextWakeMs, cfg.alarmCount, cfg.alarmGap)
            scheduleBackupTimestamps(ctx, timestamps, cycles = 5)
        }

        private fun cancelReqCode(ctx: Context, am: AlarmManager, reqCode: Int) {
            val pi = PendingIntent.getBroadcast(
                ctx,
                reqCode,
                Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_AUTO_ALARM_RING),
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            )
            if (pi != null) {
                am.cancel(pi)
                pi.cancel()
            }
        }

        fun cancelAllAutoAlarms(ctx: Context, clearFlags: Boolean = true) {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            for (i in 0 until 12) {
                cancelReqCode(ctx, am, REQ_ALARM_BASE + i)
            }
            cancelReqCode(ctx, am, REQ_SNOOZE)
            cancelReqCode(ctx, am, REQ_TEST)

            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(NOTIF_AUTO_SET_ID)
            nm.cancel(NOTIF_RINGING_ID)
            nm.cancel(7004)
            GuardPrefs.clearArmedAlarms(ctx)
            GuardPrefs.clearActiveAlarmDisplay(ctx)
            if (clearFlags) {
                GuardPrefs.clearAlarmSetTonight(ctx)
                scheduleNextGuardCheck(ctx)
            }
            LunaWidgetProvider.updateAll(ctx)
        }

        private fun postBackupScheduledNotification(ctx: Context, rangeStr: String, total: Int) {
            ensureChannels(ctx)
            val openPi = PendingIntent.getActivity(
                ctx, 31, Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val cancelPi = PendingIntent.getBroadcast(
                ctx, 32, Intent(ctx, SleepGuardReceiver::class.java).setAction(ACTION_CANCEL_AUTO_ALARM),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val title = if (total > 1) "$total alarms armed" else "Alarm armed"
            val notif = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
                .setSmallIcon(R.drawable.ic_moon)
                .setContentTitle(title)
                .setContentText(rangeStr)
                .setContentIntent(openPi)
                .setSilent(true)
                .addAction(0, "Cancel all", cancelPi)
                .build()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_AUTO_SET_ID, notif)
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
                .setSmallIcon(R.drawable.ic_moon)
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
                .setSmallIcon(R.drawable.ic_moon)
                .setContentTitle("luna auto-alarm active")
                .setContentText("$countNote ($cycles cycles)")
                .setContentIntent(openPi)
                .setOngoing(false)
                .addAction(0, "Cancel", cancelPi)
                .build()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_AUTO_SET_ID, notif)
        }

        fun launchFullScreenAlarm(
            ctx: Context,
            timeStr: String,
            cycles: Int,
            idx: Int,
            total: Int,
            reqCode: Int = REQ_ALARM_BASE,
            plannedMs: Long = System.currentTimeMillis(),
            autoSnoozeCount: Int = 0,
            isTest: Boolean = false
        ) {
            val svcIntent = Intent(ctx, AlarmPlaybackService::class.java).apply {
                action = AlarmPlaybackService.ACTION_START
                putExtra("time", timeStr)
                putExtra("cycles", cycles)
                putExtra("index", idx)
                putExtra("total", total)
                putExtra("reqCode", reqCode)
                putExtra("plannedMs", plannedMs)
                putExtra("autoSnoozeCount", autoSnoozeCount)
                putExtra("isTest", isTest)
            }
            try {
                ctx.startForegroundService(svcIntent)
            } catch (_: Exception) {
                runCatching { ctx.startService(svcIntent) }
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED -> {
                rearmPersistedAlarms(context)
                ensureRepeatingScheduleArmed(context)
                scheduleNextGuardCheck(context)
            }

            ACTION_SCHEDULE_CHECK -> {
                ensureRepeatingScheduleArmed(context)
            }

            ACTION_CANCEL_AUTO_ALARM -> {
                val planned = AlarmPlaybackService.currentPlannedMs
                val wasRinging = AlarmPlaybackService.isRinging
                val wasTest = AlarmPlaybackService.currentIsTest
                AlarmPlaybackService.stopNow(context, cancelAllFuture = true)
                cancelAllAutoAlarms(context, clearFlags = true)
                if (wasRinging && !wasTest) {
                    GuardPrefs.recordWakeDismiss(context, planned)
                    ensureRepeatingScheduleArmed(context)
                }
            }

            ACTION_DISMISS_RING -> {
                val remaining = intent.getIntExtra("remaining", 0)
                val reqCode = intent.getIntExtra("reqCode", REQ_ALARM_BASE)
                val plannedMs = intent.getLongExtra("plannedMs", System.currentTimeMillis())
                val isTest = intent.getBooleanExtra("isTest", false)
                val stopIntent = Intent(context, AlarmPlaybackService::class.java).apply {
                    action = if (remaining > 0 && !isTest) AlarmPlaybackService.ACTION_STOP_CURRENT else AlarmPlaybackService.ACTION_STOP
                    putExtra("remaining", remaining)
                    putExtra("reqCode", reqCode)
                    putExtra("plannedMs", plannedMs)
                    putExtra("isTest", isTest)
                }
                if (isTest) {
                    AlarmPlaybackService.stopNow(context, cancelAllFuture = false)
                } else if (remaining == 0) {
                    AlarmPlaybackService.stopNow(context, cancelAllFuture = true)
                    GuardPrefs.recordWakeDismiss(context, plannedMs)
                    ensureRepeatingScheduleArmed(context)
                } else {
                    runCatching { context.startService(stopIntent) }.onFailure {
                        AlarmPlaybackService.stopNow(context, cancelAllFuture = false)
                        GuardPrefs.removeArmedAlarm(context, reqCode)
                    }
                }
            }

            ACTION_SNOOZE_RING -> {
                val cycles = intent.getIntExtra("cycles", 5)
                val idx = intent.getIntExtra("index", 1)
                val total = intent.getIntExtra("total", 1)
                val isTest = intent.getBooleanExtra("isTest", false)
                AlarmPlaybackService.stopNow(context, cancelAllFuture = false)
                if (!isTest) {
                    val triggerMs = System.currentTimeMillis() + 9L * 60_000L
                    scheduleSnooze(context, triggerMs, cycles, idx, total)
                }
            }

            ACTION_SKIP_TONIGHT -> {
                GuardPrefs.markAlarmSetTonight(context)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_REMINDER_ID)
            }

            ACTION_TEST_5S -> {
                scheduleTestAlarm(context, 5_000L)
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
                val reqCode = intent.getIntExtra("reqCode", REQ_ALARM_BASE)
                val plannedMs = intent.getLongExtra("plannedMs", System.currentTimeMillis())
                val autoSnoozeCount = intent.getIntExtra("autoSnoozeCount", 0)
                val isTest = intent.getBooleanExtra("isTest", false)
                launchFullScreenAlarm(context, timeStr, cycles, idx, total, reqCode, plannedMs, autoSnoozeCount, isTest)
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
                val opt = GuardPrefs.computeOptimalWake(idleStart, cfg)
                scheduleAutoAlarms(ctx, opt.wakeMs, opt.cycles, cfg)
            } else {
                scheduleNextGuardCheck(ctx, 10L * 60_000L)
            }
        } else {
            GuardPrefs.setIdleStartMs(ctx, 0L)
            scheduleNextGuardCheck(ctx, 10L * 60_000L)
        }
    }
}
