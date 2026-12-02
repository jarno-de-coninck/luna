package dev.jarno.luna

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import androidx.core.app.NotificationCompat

class AlarmPlaybackService : Service() {
    companion object {
        const val ACTION_START = "dev.jarno.luna.ALARM_PLAY_START"
        const val ACTION_STOP = "dev.jarno.luna.ALARM_PLAY_STOP"
        const val ACTION_STOP_CURRENT = "dev.jarno.luna.ALARM_PLAY_STOP_CURRENT"
        const val ACTION_SNOOZE = "dev.jarno.luna.ALARM_PLAY_SNOOZE"
        private const val NOTIF_CANCEL_REMAINING_ID = 7004
        private const val MAX_RING_MS = 3L * 60_000L
        private const val AUTO_SNOOZE_DELAY_MS = 5L * 60_000L
        private const val MAX_AUTO_SNOOZES = 3

        @Volatile
        var isRinging: Boolean = false
            private set

        @Volatile
        var currentTimeStr: String = ""
            private set

        @Volatile
        var currentCycles: Int = 5
            private set

        @Volatile
        var currentIndex: Int = 1
            private set

        @Volatile
        var currentTotal: Int = 1
            private set

        @Volatile
        var currentReqCode: Int = 5000
            private set

        @Volatile
        var currentPlannedMs: Long = 0L
            private set

        @Volatile
        var currentAutoSnoozeCount: Int = 0
            private set

        @Volatile
        var currentIsTest: Boolean = false
            private set

        @Volatile
        private var activeInstance: AlarmPlaybackService? = null

        fun buildRingActivityIntent(ctx: Context): Intent {
            return Intent(ctx, AlarmRingActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                putExtra("time", currentTimeStr.ifEmpty { GuardPrefs.formatHM(System.currentTimeMillis()) })
                putExtra("cycles", currentCycles)
                putExtra("index", currentIndex)
                putExtra("total", currentTotal)
                putExtra("reqCode", currentReqCode)
                putExtra("plannedMs", currentPlannedMs)
                putExtra("isTest", currentIsTest)
            }
        }

        fun stopNow(ctx: Context, cancelAllFuture: Boolean = false) {
            isRinging = false
            AlarmRingActivity.finishIfActive()
            activeInstance?.stopPlaybackAndSelf()
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(SleepGuardReceiver.NOTIF_RINGING_ID)
            if (cancelAllFuture) {
                nm.cancel(NOTIF_CANCEL_REMAINING_ID)
                SleepGuardReceiver.cancelAllAutoAlarms(ctx, clearFlags = false)
            }
            runCatching { ctx.stopService(Intent(ctx, AlarmPlaybackService::class.java)) }
        }
    }

    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val handler = Handler(Looper.getMainLooper())
    private var rampRunnable: Runnable? = null

    private val autoTimeoutRunnable = Runnable {
        val isTest = currentIsTest
        val count = currentAutoSnoozeCount
        val cycles = currentCycles
        val idx = currentIndex
        val total = currentTotal
        stopPlaybackAndSelf()
        if (!isTest && count < MAX_AUTO_SNOOZES) {
            val nextMs = System.currentTimeMillis() + AUTO_SNOOZE_DELAY_MS
            SleepGuardReceiver.scheduleSnooze(this, nextMs, cycles, idx, total, autoSnoozeCount = count + 1)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        activeInstance = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        activeInstance = this
        when (intent?.action) {
            ACTION_STOP -> {
                val isTest = intent.getBooleanExtra("isTest", currentIsTest)
                val planned = intent.getLongExtra("plannedMs", currentPlannedMs)
                isRinging = false
                AlarmRingActivity.finishIfActive()
                stopPlayback()
                if (!isTest) {
                    SleepGuardReceiver.cancelAllAutoAlarms(this, clearFlags = false)
                    GuardPrefs.recordWakeDismiss(this, planned)
                    SleepGuardReceiver.ensureRepeatingScheduleArmed(this)
                }
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_CANCEL_REMAINING_ID)
                runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_STOP_CURRENT -> {
                val remaining = intent.getIntExtra("remaining", 0)
                val reqCode = intent.getIntExtra("reqCode", currentReqCode)
                val planned = intent.getLongExtra("plannedMs", currentPlannedMs)
                val isTest = intent.getBooleanExtra("isTest", currentIsTest)
                isRinging = false
                AlarmRingActivity.finishIfActive()
                stopPlayback()
                runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
                if (!isTest) {
                    GuardPrefs.removeArmedAlarm(this, reqCode)
                    if (remaining > 0) {
                        postCancelRemainingPopup(remaining)
                    } else {
                        SleepGuardReceiver.cancelAllAutoAlarms(this, clearFlags = false)
                        GuardPrefs.recordWakeDismiss(this, planned)
                        SleepGuardReceiver.ensureRepeatingScheduleArmed(this)
                    }
                    LunaWidgetProvider.updateAll(this)
                }
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_SNOOZE -> {
                val cycles = intent.getIntExtra("cycles", currentCycles)
                val idx = intent.getIntExtra("index", currentIndex)
                val total = intent.getIntExtra("total", currentTotal)
                val isTest = intent.getBooleanExtra("isTest", currentIsTest)
                isRinging = false
                AlarmRingActivity.finishIfActive()
                stopPlayback()
                if (!isTest) {
                    val triggerMs = System.currentTimeMillis() + 9L * 60_000L
                    SleepGuardReceiver.scheduleSnooze(this, triggerMs, cycles, idx, total)
                }
                runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_START -> {
                val timeStr = intent.getStringExtra("time") ?: GuardPrefs.formatHM(System.currentTimeMillis())
                val cycles = intent.getIntExtra("cycles", 5)
                val idx = intent.getIntExtra("index", 1)
                val total = intent.getIntExtra("total", 1)
                val reqCode = intent.getIntExtra("reqCode", 5000)
                val plannedMs = intent.getLongExtra("plannedMs", System.currentTimeMillis())
                val autoSnoozeCount = intent.getIntExtra("autoSnoozeCount", 0)
                val isTest = intent.getBooleanExtra("isTest", false)

                currentTimeStr = timeStr
                currentCycles = cycles
                currentIndex = idx
                currentTotal = total
                currentReqCode = reqCode
                currentPlannedMs = plannedMs
                currentAutoSnoozeCount = autoSnoozeCount
                currentIsTest = isTest
                isRinging = true

                SleepGuardReceiver.ensureChannels(this)
                acquireCpuWakeLock()

                val actIntent = buildRingActivityIntent(this)
                val fullScreenPi = PendingIntent.getActivity(
                    this, 88, actIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val dismissPi = PendingIntent.getBroadcast(
                    this, 89,
                    Intent(this, SleepGuardReceiver::class.java)
                        .setAction(SleepGuardReceiver.ACTION_DISMISS_RING)
                        .putExtra("remaining", (total - idx).coerceAtLeast(0))
                        .putExtra("reqCode", reqCode)
                        .putExtra("plannedMs", plannedMs)
                        .putExtra("isTest", isTest),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val snoozePi = PendingIntent.getBroadcast(
                    this, 90,
                    Intent(this, SleepGuardReceiver::class.java)
                        .setAction(SleepGuardReceiver.ACTION_SNOOZE_RING)
                        .putExtra("cycles", cycles)
                        .putExtra("index", idx)
                        .putExtra("total", total)
                        .putExtra("isTest", isTest),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val subtitle = when {
                    isTest -> "Test alarm"
                    total > 1 -> "Alarm $idx/$total · $cycles cycles"
                    else -> "$cycles sleep cycles"
                }
                val notif = NotificationCompat.Builder(this, SleepGuardReceiver.CHANNEL_ALARM)
                    .setSmallIcon(R.drawable.ic_moon)
                    .setContentTitle("Wake up · $timeStr")
                    .setContentText(subtitle)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setAutoCancel(false)
                    .setFullScreenIntent(fullScreenPi, true)
                    .setContentIntent(fullScreenPi)
                    .addAction(0, "Snooze 9m", snoozePi)
                    .addAction(0, "Dismiss", dismissPi)
                    .build()

                // Post foreground notification with fullScreenIntent BEFORE audio while screen is off
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(
                            SleepGuardReceiver.NOTIF_RINGING_ID,
                            notif,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                        )
                    } else {
                        startForeground(SleepGuardReceiver.NOTIF_RINGING_ID, notif)
                    }
                } catch (_: Exception) {
                    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    nm.notify(SleepGuardReceiver.NOTIF_RINGING_ID, notif)
                }

                val isLast = total > 1 && idx >= total
                val cfg = GuardPrefs.loadConfig(this)
                val shouldRamp = cfg.ramp && !isLast && !isTest
                startAlarmAudio(aggressive = isLast, ramp = shouldRamp)

                handler.removeCallbacks(autoTimeoutRunnable)
                handler.postDelayed(autoTimeoutRunnable, MAX_RING_MS)

                return START_NOT_STICKY
            }

            else -> {
                stopSelf()
                return START_NOT_STICKY
            }
        }
    }

    private fun stopPlaybackAndSelf() {
        isRinging = false
        AlarmRingActivity.finishIfActive()
        stopPlayback()
        runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
        stopSelf()
    }

    private fun postCancelRemainingPopup(remaining: Int) {
        SleepGuardReceiver.ensureChannels(this)
        val cancelPi = PendingIntent.getBroadcast(
            this, 92,
            Intent(this, SleepGuardReceiver::class.java).setAction(SleepGuardReceiver.ACTION_CANCEL_AUTO_ALARM),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openPi = PendingIntent.getActivity(
            this, 93, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val word = if (remaining == 1) "alarm" else "alarms"
        val notif = NotificationCompat.Builder(this, SleepGuardReceiver.CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_moon)
            .setContentTitle("Awake? $remaining more $word armed")
            .setContentText("Tap below to turn off the rest of your backup alarms")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setSilent(true)
            .setAutoCancel(true)
            .setContentIntent(openPi)
            .addAction(0, "I'm awake · Cancel rest", cancelPi)
            .build()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIF_CANCEL_REMAINING_ID, notif)
    }

    private fun acquireCpuWakeLock() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock?.let { if (it.isHeld) it.release() }
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "luna:AlarmCpu")
                .apply { acquire(MAX_RING_MS + 15_000L) }
        } catch (_: Exception) {}
    }

    private fun startAlarmAudio(aggressive: Boolean = false, ramp: Boolean = false) {
        stopPlayback()
        val candidates = mutableListOf<Uri>()
        GuardPrefs.getAlarmToneUri(this)?.takeIf { it.isNotEmpty() }?.let { candidates.add(Uri.parse(it)) }
        runCatching {
            Settings.System.getString(contentResolver, "oplus_customize_default_alarm")
        }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { candidates.add(Uri.parse(it)) }
        RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)?.let { candidates.add(it) }
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)?.let { candidates.add(it) }
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)?.let { candidates.add(it) }

        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        for (uri in candidates) {
            try {
                val mp = MediaPlayer().apply {
                    setAudioAttributes(attrs)
                    setDataSource(this@AlarmPlaybackService, uri)
                    isLooping = true
                    prepare()
                    val initVol = if (ramp) 0.15f else 1.0f
                    setVolume(initVol, initVol)
                    start()
                }
                player = mp
                if (ramp) startVolumeRamp(mp)
                break
            } catch (_: Exception) {
                // Try next URI
            }
        }

        try {
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            val pattern = if (aggressive) longArrayOf(0, 800, 160, 800, 160) else longArrayOf(0, 500, 400)
            vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
        } catch (_: Exception) {}
    }

    private fun startVolumeRamp(mp: MediaPlayer) {
        rampRunnable?.let { handler.removeCallbacks(it) }
        val startMs = System.currentTimeMillis()
        val durationMs = 30_000L
        val tick = object : Runnable {
            override fun run() {
                if (player !== mp) return
                val frac = ((System.currentTimeMillis() - startMs).toFloat() / durationMs).coerceIn(0f, 1f)
                val vol = 0.15f + 0.85f * frac
                runCatching { mp.setVolume(vol, vol) }
                if (frac < 1f) {
                    handler.postDelayed(this, 500L)
                }
            }
        }
        rampRunnable = tick
        handler.postDelayed(tick, 500L)
    }

    private fun stopPlayback() {
        handler.removeCallbacks(autoTimeoutRunnable)
        rampRunnable?.let { handler.removeCallbacks(it) }
        rampRunnable = null
        runCatching {
            player?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        }
        player = null
        runCatching { vibrator?.cancel() }
        runCatching { wakeLock?.let { if (it.isHeld) it.release() } }
        wakeLock = null
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(SleepGuardReceiver.NOTIF_RINGING_ID)
    }

    override fun onDestroy() {
        isRinging = false
        if (activeInstance === this) activeInstance = null
        stopPlayback()
        super.onDestroy()
    }
}
