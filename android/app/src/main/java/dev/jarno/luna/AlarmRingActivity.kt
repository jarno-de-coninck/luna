package dev.jarno.luna

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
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
import android.widget.GridLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.lang.ref.WeakReference
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

class AlarmRingActivity : AppCompatActivity() {
    companion object {
        @Volatile
        private var activeRef: WeakReference<AlarmRingActivity>? = null

        fun finishIfActive() {
            val act = activeRef?.get() ?: return
            act.runOnUiThread {
                if (!act.isFinishing && !act.isDestroyed) {
                    act.finish()
                }
            }
        }
    }

    private var pulseAnim: ObjectAnimator? = null
    private val holdHandler = Handler(Looper.getMainLooper())
    private var holdRunnable: Runnable? = null

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    @SuppressLint("ClickableViewAccessibility")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activeRef = WeakReference(this)

        // Show directly over the lockscreen without asking to unlock
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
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
        val reqCode = intent.getIntExtra("reqCode", 5000)
        val plannedMs = intent.getLongExtra("plannedMs", System.currentTimeMillis())
        val isTest = intent.getBooleanExtra("isTest", false)
        val remaining = (total - idx).coerceAtLeast(0)
        val isLast = total > 1 && idx >= total
        val useMath = isLast && !isTest && GuardPrefs.loadConfig(this).dismissChallenge == "math"
        val dateStr = SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(Date())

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
                topMargin = dp(90)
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
            setPadding(dp(28), dp(if (useMath) 52 else 88), dp(28), dp(if (useMath) 32 else 52))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val logoBadge = FrameLayout(this).apply {
            val size = dp(if (useMath) 44 else 56)
            layoutParams = LinearLayout.LayoutParams(size, size).apply {
                bottomMargin = dp(if (useMath) 10 else 20)
            }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(if (isLast) "#28f43f5e" else "#20c8a2e8"))
                setStroke(dp(1), Color.parseColor(if (isLast) "#66fda4af" else "#40dcc8f5"))
            }
            addView(ImageView(this@AlarmRingActivity).apply {
                setImageResource(R.drawable.ic_moon)
                setColorFilter(Color.parseColor(if (isLast) "#fda4af" else "#e5d4f7"))
                val iconSz = dp(if (useMath) 20 else 26)
                layoutParams = FrameLayout.LayoutParams(iconSz, iconSz, Gravity.CENTER)
            })
        }

        val clockTv = TextView(this).apply {
            text = timeStr
            textSize = if (useMath) 64f else 84f
            typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
            letterSpacing = -0.04f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            includeFontPadding = false
        }

        val dateTv = TextView(this).apply {
            text = dateStr
            textSize = 14f
            letterSpacing = 0.03f
            setTextColor(Color.parseColor("#9ea3b8"))
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(6)
            }
        }

        val cycleSub = TextView(this).apply {
            text = when {
                isTest -> "TEST ALARM"
                isLast -> "FINAL ALARM  ·  $idx / $total"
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
                topMargin = dp(12)
            }
        }

        val spacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
        }

        val triggerStop = { stopAll: Boolean ->
            val action = if (stopAll || isTest) AlarmPlaybackService.ACTION_STOP else AlarmPlaybackService.ACTION_STOP_CURRENT
            val stopIntent = Intent(this, AlarmPlaybackService::class.java)
                .setAction(action)
                .putExtra("remaining", remaining)
                .putExtra("reqCode", reqCode)
                .putExtra("plannedMs", plannedMs)
                .putExtra("isTest", isTest)
            runCatching { startService(stopIntent) }.onFailure {
                AlarmPlaybackService.stopNow(this, cancelAllFuture = stopAll && !isTest)
            }
            finish()
        }

        val snoozeBtn = makeGlassButton(
            label = "Snooze 9 min",
            topColor = "#1affffff",
            bottomColor = "#0dffffff",
            strokeColor = "#2bffffff",
            heightDp = if (useMath) 48 else 58
        ) {
            val snoozeIntent = Intent(this, AlarmPlaybackService::class.java)
                .setAction(AlarmPlaybackService.ACTION_SNOOZE)
                .putExtra("cycles", cycles)
                .putExtra("index", idx)
                .putExtra("total", total)
                .putExtra("isTest", isTest)
            runCatching { startService(snoozeIntent) }.onFailure {
                AlarmPlaybackService.stopNow(this, cancelAllFuture = false)
                if (!isTest) {
                    SleepGuardReceiver.scheduleSnooze(
                        this, System.currentTimeMillis() + 9L * 60_000L, cycles, idx, total
                    )
                }
            }
            finish()
        }

        content.addView(logoBadge)
        content.addView(clockTv)
        content.addView(dateTv)
        content.addView(cycleSub)
        content.addView(spacer)
        content.addView(snoozeBtn)

        if (useMath) {
            content.addView(buildMathChallengeView { triggerStop(true) })
        } else {
            val dismissBtn = makeGlassButton(
                label = if (isLast) "Hold 2s to dismiss" else "Dismiss",
                topColor = if (isLast) "#88e11d48" else "#75c8a2e8",
                bottomColor = if (isLast) "#779f1239" else "#667e63c4",
                strokeColor = if (isLast) "#77fda4af" else "#66ffffff"
            ) {
                if (!isLast) {
                    triggerStop(remaining == 0)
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
                                        triggerStop(true)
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
            content.addView(dismissBtn)
        }

        container.addView(halo)
        container.addView(content)
        setContentView(container)
    }

    private fun buildMathChallengeView(onSolved: () -> Unit): LinearLayout {
        val a = Random.nextInt(12, 49)
        val b = Random.nextInt(11, 39)
        val answer = a + b
        var typed = ""

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
            setPadding(dp(14), dp(14), dp(14), dp(14))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#18ffffff"))
                cornerRadius = dp(20).toFloat()
                setStroke(dp(1), Color.parseColor("#44fda4af"))
            }
        }

        val promptTv = TextView(this).apply {
            text = "$a + $b = ?"
            textSize = 24f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10) }
        }
        box.addView(promptTv)

        val grid = GridLayout(this).apply {
            columnCount = 3
            rowCount = 4
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val keys = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK")
        for (key in keys) {
            val isOk = key == "OK"
            val btn = Button(this).apply {
                text = key
                textSize = 16f
                isAllCaps = false
                stateListAnimator = null
                setTextColor(Color.WHITE)
                background = GradientDrawable().apply {
                    setColor(Color.parseColor(if (isOk) "#88e11d48" else "#1affffff"))
                    cornerRadius = dp(12).toFloat()
                    setStroke(dp(1), Color.parseColor(if (isOk) "#77fda4af" else "#22ffffff"))
                }
                layoutParams = GridLayout.LayoutParams().apply {
                    width = 0
                    height = dp(44)
                    columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                    setMargins(dp(4), dp(4), dp(4), dp(4))
                }
                setOnClickListener {
                    when (key) {
                        "C" -> typed = ""
                        "OK" -> {
                            if (typed.toIntOrNull() == answer) {
                                onSolved()
                                return@setOnClickListener
                            } else {
                                typed = ""
                                promptTv.text = "$a + $b = Try again"
                                return@setOnClickListener
                            }
                        }
                        else -> if (typed.length < 3) typed += key
                    }
                    promptTv.text = if (typed.isEmpty()) "$a + $b = ?" else "$a + $b = $typed"
                    if (typed.toIntOrNull() == answer) {
                        onSolved()
                    }
                }
            }
            grid.addView(btn)
        }
        box.addView(grid)
        return box
    }

    private fun makeGlassButton(
        label: String,
        topColor: String,
        bottomColor: String,
        strokeColor: String,
        heightDp: Int = 58,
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
                dp(heightDp)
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
        if (activeRef?.get() === this) activeRef = null
        super.onDestroy()
    }
}
