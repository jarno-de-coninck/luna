package dev.jarno.luna

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AlarmRingActivity : AppCompatActivity() {
    private var pulseAnim: ObjectAnimator? = null
    private val holdHandler = Handler(Looper.getMainLooper())
    private var holdRunnable: Runnable? = null

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    @SuppressLint("ClickableViewAccessibility")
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

        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }

        val timeStr = intent.getStringExtra("time") ?: GuardPrefs.formatHM(System.currentTimeMillis())
        val cycles = intent.getIntExtra("cycles", 5)
        val idx = intent.getIntExtra("index", 1)
        val total = intent.getIntExtra("total", 1)
        val remaining = (total - idx).coerceAtLeast(0)
        val isLast = total > 1 && idx >= total
        val fromExistingRing = intent.getBooleanExtra("fromExistingRing", false)
        val dateStr = SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(Date())

        if (!fromExistingRing) {
            val svcIntent = Intent(this, AlarmPlaybackService::class.java).apply {
                action = AlarmPlaybackService.ACTION_START
                putExtra("time", timeStr)
                putExtra("cycles", cycles)
                putExtra("index", idx)
                putExtra("total", total)
            }
            runCatching { startForegroundService(svcIntent) }.onFailure {
                runCatching { startService(svcIntent) }
            }
        }

        val container = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                gradientType = GradientDrawable.RADIAL_GRADIENT
                colors = if (isLast) {
                    intArrayOf(
                        Color.parseColor("#471d32"),
                        Color.parseColor("#180f1c"),
                        Color.parseColor("#07070b")
                    )
                } else {
                    intArrayOf(
                        Color.parseColor("#2d1f48"),
                        Color.parseColor("#11101d"),
                        Color.parseColor("#07070b")
                    )
                }
                setGradientCenter(0.5f, 0.32f)
                gradientRadius = dp(420).toFloat()
            }
        }

        val halo = View(this).apply {
            layoutParams = FrameLayout.LayoutParams(dp(290), dp(290), Gravity.CENTER_HORIZONTAL).apply {
                topMargin = dp(110)
            }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                gradientType = GradientDrawable.RADIAL_GRADIENT
                colors = intArrayOf(
                    Color.parseColor(if (isLast) "#55f43f5e" else "#44c8a2e8"),
                    Color.TRANSPARENT
                )
                gradientRadius = dp(145).toFloat()
            }
        }
        pulseAnim = ObjectAnimator.ofFloat(halo, View.ALPHA, 0.3f, 1.0f).apply {
            duration = if (isLast) 900 else 2200
            repeatMode = ValueAnimator.REVERSE
            repeatCount = ValueAnimator.INFINITE
            start()
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(28), dp(96), dp(28), dp(52))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val logoBadge = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(56), dp(56))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#18ffffff"))
                setStroke(dp(1), Color.parseColor(if (isLast) "#55fda4af" else "#30ffffff"))
            }
            addView(
                ImageView(this@AlarmRingActivity).apply {
                    setImageResource(R.drawable.ic_moon)
                    layoutParams = FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER)
                }
            )
        }

        val clockTv = TextView(this).apply {
            text = timeStr
            textSize = 88f
            typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
            letterSpacing = -0.03f
            setTextColor(Color.parseColor("#f7f8fc"))
            gravity = Gravity.CENTER
            setPadding(0, dp(32), 0, dp(6))
        }

        val dateTv = TextView(this).apply {
            text = dateStr
            textSize = 14f
            setTextColor(Color.parseColor("#9ea3b8"))
            gravity = Gravity.CENTER
        }

        val cycleSub = TextView(this).apply {
            text = when {
                isLast -> "Final alarm  ·  $idx / $total"
                total > 1 -> "$cycles cycles  ·  $idx / $total"
                else -> "$cycles sleep cycles"
            }
            textSize = 12f
            letterSpacing = 0.04f
            setTextColor(Color.parseColor(if (isLast) "#fda4af" else "#d8bdf2"))
            setPadding(dp(14), dp(5), dp(14), dp(5))
            background = GradientDrawable().apply {
                setColor(Color.parseColor(if (isLast) "#22f43f5e" else "#14c8a2e8"))
                cornerRadius = dp(99).toFloat()
                setStroke(dp(1), Color.parseColor(if (isLast) "#44fda4af" else "#26c8a2e8"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(14)
            }
        }

        val spacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
        }

        val snoozeBtn = makeGlassButton(
            label = "Snooze 9 min",
            topColor = "#1affffff",
            bottomColor = "#0dffffff",
            strokeColor = "#2bffffff"
        ) {
            val snoozeIntent = Intent(this, AlarmPlaybackService::class.java)
                .setAction(AlarmPlaybackService.ACTION_SNOOZE)
                .putExtra("cycles", cycles)
            runCatching { startService(snoozeIntent) }.onFailure {
                AlarmPlaybackService.stopNow(this, cancelAllFuture = false)
                SleepGuardReceiver.scheduleBackupTimestamps(this, listOf(System.currentTimeMillis() + 9L * 60_000L), cycles)
            }
            finish()
        }

        val dismissBtn = makeGlassButton(
            label = if (isLast) "Hold 2s to dismiss" else "Dismiss",
            topColor = if (isLast) "#88e11d48" else "#75c8a2e8",
            bottomColor = if (isLast) "#779f1239" else "#667e63c4",
            strokeColor = if (isLast) "#77fda4af" else "#66ffffff"
        ) {
            if (!isLast) {
                val action = if (remaining > 0) AlarmPlaybackService.ACTION_STOP_CURRENT else AlarmPlaybackService.ACTION_STOP
                val stopIntent = Intent(this, AlarmPlaybackService::class.java)
                    .setAction(action)
                    .putExtra("remaining", remaining)
                runCatching { startService(stopIntent) }.onFailure {
                    AlarmPlaybackService.stopNow(this, cancelAllFuture = remaining == 0)
                }
                finish()
            }
        }

        if (isLast) {
            dismissBtn.setOnTouchListener { v, event ->
                when (event.action) {
                    MotionEvent.ACTION_DOWN -> {
                        val btn = v as Button
                        val startMs = System.currentTimeMillis()
                        val holdTotalMs = 2000L
                        val tick = object : Runnable {
                            override fun run() {
                                val elapsed = System.currentTimeMillis() - startMs
                                val left = ((holdTotalMs - elapsed) / 1000.0).coerceAtLeast(0.0)
                                if (elapsed >= holdTotalMs) {
                                    runCatching {
                                        startService(
                                            Intent(this@AlarmRingActivity, AlarmPlaybackService::class.java)
                                                .setAction(AlarmPlaybackService.ACTION_STOP)
                                        )
                                    }.onFailure {
                                        AlarmPlaybackService.stopNow(this@AlarmRingActivity, cancelAllFuture = true)
                                    }
                                    finish()
                                } else {
                                    btn.text = String.format(Locale.US, "Keep holding... %.1fs", left)
                                    holdHandler.postDelayed(this, 80)
                                }
                            }
                        }
                        holdRunnable = tick
                        holdHandler.post(tick)
                        true
                    }

                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        holdRunnable?.let { holdHandler.removeCallbacks(it) }
                        (v as Button).text = "Hold 2s to dismiss"
                        true
                    }

                    else -> false
                }
            }
        }

        content.addView(logoBadge)
        content.addView(clockTv)
        content.addView(dateTv)
        content.addView(cycleSub)
        content.addView(spacer)
        content.addView(snoozeBtn)
        content.addView(dismissBtn)

        container.addView(halo)
        container.addView(content)
        setContentView(container)
    }

    private fun makeGlassButton(
        label: String,
        topColor: String,
        bottomColor: String,
        strokeColor: String,
        onClick: () -> Unit
    ): Button {
        return Button(this).apply {
            text = label
            textSize = 16f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            isAllCaps = false
            stateListAnimator = null
            setTextColor(Color.WHITE)
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(Color.parseColor(topColor), Color.parseColor(bottomColor))
            ).apply {
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), Color.parseColor(strokeColor))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(58)
            ).apply {
                topMargin = dp(12)
            }
            setOnClickListener { onClick() }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        recreate()
    }

    override fun onDestroy() {
        pulseAnim?.cancel()
        holdRunnable?.let { holdHandler.removeCallbacks(it) }
        super.onDestroy()
    }
}
