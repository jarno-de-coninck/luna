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
import android.os.IBinder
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
    }

    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopPlayback()
                SleepGuardReceiver.cancelAllAutoAlarms(this, clearFlags = false)
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_CANCEL_REMAINING_ID)
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_STOP_CURRENT -> {
                val remaining = intent.getIntExtra("remaining", 0)
                stopPlayback()
                stopForeground(STOP_FOREGROUND_REMOVE)
                if (remaining > 0) {
                    postCancelRemainingPopup(remaining)
                } else {
                    SleepGuardReceiver.cancelAllAutoAlarms(this, clearFlags = false)
                }
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_SNOOZE -> {
                val cycles = intent.getIntExtra("cycles", 5)
                stopPlayback()
                val triggerMs = System.currentTimeMillis() + 9L * 60_000L
                SleepGuardReceiver.scheduleBackupTimestamps(this, listOf(triggerMs), cycles)
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }

            else -> {
                val timeStr = intent?.getStringExtra("time") ?: GuardPrefs.formatHM(System.currentTimeMillis())
                val cycles = intent?.getIntExtra("cycles", 5) ?: 5
                val idx = intent?.getIntExtra("index", 1) ?: 1
                val total = intent?.getIntExtra("total", 1) ?: 1

                SleepGuardReceiver.ensureChannels(this)
                wakeScreenBriefly()

                val actIntent = Intent(this, AlarmRingActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    putExtra("time", timeStr)
                    putExtra("cycles", cycles)
                    putExtra("index", idx)
                    putExtra("total", total)
                }
                val fullScreenPi = PendingIntent.getActivity(
                    this, 88, actIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val dismissPi = PendingIntent.getService(
                    this, 89, Intent(this, AlarmPlaybackService::class.java).setAction(ACTION_STOP),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val snoozePi = PendingIntent.getService(
                    this, 90,
                    Intent(this, AlarmPlaybackService::class.java).setAction(ACTION_SNOOZE).putExtra("cycles", cycles),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val subtitle = if (total > 1) "Alarm $idx/$total · $cycles cycles" else "$cycles sleep cycles"
                val notif = NotificationCompat.Builder(this, SleepGuardReceiver.CHANNEL_ALARM)
                    .setSmallIcon(R.drawable.ic_moon)
                    .setContentTitle("Wake up · $timeStr")
                    .setContentText(subtitle)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setFullScreenIntent(fullScreenPi, true)
                    .setContentIntent(fullScreenPi)
                    .addAction(0, "Snooze 9m", snoozePi)
                    .addAction(0, "Dismiss", dismissPi)
                    .build()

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
                startAlarmAudio(aggressive = isLast)
                runCatching { startActivity(actIntent) }
                return START_STICKY
            }
        }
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

    @Suppress("DEPRECATION")
    private fun wakeScreenBriefly() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock?.let { if (it.isHeld) it.release() }
            wakeLock = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
                "luna:AlarmWake"
            ).apply { acquire(30_000L) }
        } catch (_: Exception) {}
    }

    private fun startAlarmAudio(aggressive: Boolean = false) {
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

        // MediaPlayer with USAGE_ALARM plays on the system Alarm Volume stream even on Vibrate/Silent mode!
        for (uri in candidates) {
            try {
                val mp = MediaPlayer().apply {
                    setAudioAttributes(attrs)
                    setDataSource(this@AlarmPlaybackService, uri)
                    isLooping = true
                    prepare()
                    start()
                }
                player = mp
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

    private fun stopPlayback() {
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
        stopPlayback()
        super.onDestroy()
    }
}
