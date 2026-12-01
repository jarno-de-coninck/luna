package dev.jarno.luna

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class AlarmRingActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        }
        @Suppress("DEPRECATION")
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        )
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
            text = "LUNA ALARM"
            textSize = 12f
            letterSpacing = 0.16f
            setTextColor(Color.parseColor("#c8a2e8"))
            gravity = Gravity.CENTER
        }

        val clockTv = TextView(this).apply {
            text = timeStr
            textSize = 72f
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

        val snoozeBtn = makeBtn("Snooze 9m", "#1f2030") {
            startService(
                Intent(this, AlarmPlaybackService::class.java)
                    .setAction(AlarmPlaybackService.ACTION_SNOOZE)
                    .putExtra("cycles", cycles)
            )
            finish()
        }

        val dismissBtn = makeBtn("Dismiss", "#5a4585") {
            startService(
                Intent(this, AlarmPlaybackService::class.java)
                    .setAction(AlarmPlaybackService.ACTION_STOP)
            )
            finish()
        }

        root.addView(labelTop)
        root.addView(clockTv)
        root.addView(subTv)
        root.addView(spacer)
        root.addView(snoozeBtn)
        root.addView(dismissBtn)
        setContentView(root)
    }

    private fun makeBtn(label: String, bgHex: String, onClick: () -> Unit): Button {
        return Button(this).apply {
            text = label
            textSize = 16f
            isAllCaps = false
            setTextColor(Color.WHITE)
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
}
