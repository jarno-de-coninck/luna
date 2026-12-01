package dev.jarno.luna

import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class AlarmRingActivity : AppCompatActivity() {
    private var ringtone: Ringtone? = null
    private var vibrator: Vibrator? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = Color.parseColor("#07070b")
        window.navigationBarColor = Color.parseColor("#07070b")

        val timeStr = intent.getStringExtra("time") ?: GuardPrefs.formatHM(System.currentTimeMillis())
        val cycles = intent.getIntExtra("cycles", 5)
        val idx = intent.getIntExtra("index", 1)
        val total = intent.getIntExtra("total", 1)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundColor(Color.parseColor("#07070b"))
            setPadding(72, 180, 72, 120)
        }

        val labelTop = TextView(this).apply {
            text = "LUNA AUTO ALARM"
            textSize = 12f
            letterSpacing = 0.16f
            setTextColor(Color.parseColor("#c8a2e8"))
            gravity = Gravity.CENTER
        }

        val clockTv = TextView(this).apply {
            text = timeStr
            textSize = 68f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(0, 18, 0, 8)
        }

        val subTv = TextView(this).apply {
            text = if (total > 1) "Alarm $idx of $total · $cycles cycles" else "$cycles sleep cycles"
            textSize = 14f
            setTextColor(Color.parseColor("#9ea3b8"))
            gravity = Gravity.CENTER
        }

        val spacer = LinearLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
        }

        val snoozeBtn = makeBtn("Snooze 9m", "#1f2030", "#ffffff") {
            stopMedia()
            scheduleSnooze(cycles)
            finish()
        }

        val dismissBtn = makeBtn("Dismiss", "#5a4585", "#ffffff") {
            stopMedia()
            SleepGuardReceiver.cancelAllAutoAlarms(this, clearFlags = false)
            finish()
        }

        root.addView(labelTop)
        root.addView(clockTv)
        root.addView(subTv)
        root.addView(spacer)
        root.addView(snoozeBtn)
        root.addView(dismissBtn)
        setContentView(root)

        startAlarmSound()
    }

    private fun makeBtn(label: String, bgHex: String, textHex: String, onClick: () -> Unit): Button {
        return Button(this).apply {
            text = label
            textSize = 16f
            isAllCaps = false
            setTextColor(Color.parseColor(textHex))
            background = GradientDrawable().apply {
                setColor(Color.parseColor(bgHex))
                cornerRadius = 42f
                setStroke(2, Color.parseColor("#38ffffff"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 28
            }
            setPadding(0, 44, 0, 44)
            setOnClickListener { onClick() }
        }
    }

    private fun startAlarmSound() {
        val candidates = mutableListOf<android.net.Uri>()
        GuardPrefs.getAlarmToneUri(this)?.takeIf { it.isNotEmpty() }?.let {
            candidates.add(android.net.Uri.parse(it))
        }
        runCatching {
            android.provider.Settings.System.getString(contentResolver, "oplus_customize_default_alarm")
        }.getOrNull()?.takeIf { it.isNotEmpty() }?.let {
            candidates.add(android.net.Uri.parse(it))
        }
        RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)?.let {
            candidates.add(it)
        }
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)?.let { candidates.add(it) }
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)?.let { candidates.add(it) }

        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        for (uri in candidates) {
            try {
                val r = RingtoneManager.getRingtone(this, uri) ?: continue
                r.audioAttributes = attrs
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) r.isLooping = true
                r.play()
                ringtone = r
                break
            } catch (_: Exception) {
                // Try next fallback URI
            }
        }

        try {
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            vibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 500, 400), 0))
        } catch (_: Exception) {}
    }

    private fun stopMedia() {
        runCatching { ringtone?.stop() }
        runCatching { vibrator?.cancel() }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(SleepGuardReceiver.NOTIF_RINGING_ID)
    }

    private fun scheduleSnooze(cycles: Int) {
        val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val triggerMs = System.currentTimeMillis() + 9L * 60_000L
        val ringIntent = Intent(this, SleepGuardReceiver::class.java).apply {
            action = SleepGuardReceiver.ACTION_AUTO_ALARM_RING
            putExtra("time", GuardPrefs.formatHM(triggerMs))
            putExtra("cycles", cycles)
            putExtra("index", 1)
            putExtra("total", 1)
        }
        val pi = PendingIntent.getBroadcast(
            this, 5099, ringIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val showPi = PendingIntent.getActivity(
            this, 5099, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        runCatching { am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerMs, showPi), pi) }
    }

    override fun onDestroy() {
        stopMedia()
        super.onDestroy()
    }
}
