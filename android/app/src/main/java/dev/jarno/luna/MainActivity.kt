package dev.jarno.luna

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    companion object {
        private const val SITE_URL = "https://jarno-de-coninck.github.io/luna/"
        private const val REQ_NOTIF_PERM = 101
        private const val REQ_RINGTONE_PICKER = 102
    }

    private lateinit var webView: WebView
    private var dndActivatedByLuna = false
    private var prevInterruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
    private var prevPolicy: NotificationManager.Policy? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#07070b")
        window.navigationBarColor = Color.parseColor("#07070b")

        SleepGuardReceiver.ensureChannels(this)
        requestNotificationPermissionIfNeeded()
        SleepGuardReceiver.scheduleNextGuardCheck(this)
        SleepGuardReceiver.ensureRepeatingScheduleArmed(this)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#07070b"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = if (isOnline()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString() ?: return false
                    return if (url.startsWith("https://jarno-de-coninck.github.io/luna")) {
                        false
                    } else {
                        runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                        true
                    }
                }
            }
            webChromeClient = WebChromeClient()
            addJavascriptInterface(LunaBridge(), "LunaAndroid")
        }

        setContentView(webView)
        webView.loadUrl(SITE_URL)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    override fun onResume() {
        super.onResume()
        if (AlarmPlaybackService.isRinging) {
            runCatching { startActivity(AlarmPlaybackService.buildRingActivityIntent(this)) }
        }
    }

    override fun onDestroy() {
        restoreDndIfNeeded()
        super.onDestroy()
    }

    @Deprecated("Handled for RingtonePicker")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_RINGTONE_PICKER && resultCode == RESULT_OK && data != null) {
            @Suppress("DEPRECATION")
            val uri = data.getParcelableExtra<Uri>(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
            if (uri != null) {
                val title = runCatching {
                    android.media.RingtoneManager.getRingtone(this, uri)?.getTitle(this)
                }.getOrNull() ?: "Custom alarm"
                GuardPrefs.saveAlarmTone(this, uri.toString(), title)
                val q = JSONObject.quote(title)
                webView.evaluateJavascript("window.__lunaTonePicked && window.__lunaTonePicked($q);", null)
            }
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this, Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF_PERM
                )
            }
        }
    }

    private fun applyImmersiveMode(enabled: Boolean) {
        val ctrl = WindowInsetsControllerCompat(window, window.decorView)
        if (enabled) {
            ctrl.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            ctrl.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            ctrl.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun enableCallsOnlyDnd() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.isNotificationPolicyAccessGranted) return
        try {
            if (!dndActivatedByLuna) {
                prevInterruptionFilter = nm.currentInterruptionFilter
                prevPolicy = nm.notificationPolicy
            }
            val cats = NotificationManager.Policy.PRIORITY_CATEGORY_CALLS or
                NotificationManager.Policy.PRIORITY_CATEGORY_ALARMS or
                NotificationManager.Policy.PRIORITY_CATEGORY_REPEAT_CALLERS
            nm.notificationPolicy = NotificationManager.Policy(
                cats,
                NotificationManager.Policy.PRIORITY_SENDERS_ANY,
                NotificationManager.Policy.PRIORITY_SENDERS_STARRED
            )
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
            dndActivatedByLuna = true
        } catch (_: Exception) {}
    }

    private fun restoreDndIfNeeded() {
        if (!dndActivatedByLuna) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.isNotificationPolicyAccessGranted) {
            dndActivatedByLuna = false
            return
        }
        try {
            prevPolicy?.let { nm.notificationPolicy = it }
            nm.setInterruptionFilter(prevInterruptionFilter)
        } catch (_: Exception) {}
        dndActivatedByLuna = false
    }

    fun notifyUpdateProgress(percent: Int, status: String) {
        val safeStatus = JSONObject.quote(status)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("window.__lunaUpdateProgress && window.__lunaUpdateProgress($percent, $safeStatus);", null)
            }
        }
    }

    private fun isOnline(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    inner class LunaBridge {
        @JavascriptInterface
        fun setMultiAlarms(timestampsJson: String, @Suppress("UNUSED_PARAMETER") label: String, cycles: Int): Boolean {
            val arr = runCatching { org.json.JSONArray(timestampsJson) }.getOrNull() ?: return false
            if (arr.length() == 0) return false
            val all = (0 until arr.length()).map { arr.getLong(it) }
            SleepGuardReceiver.scheduleBackupTimestamps(this@MainActivity, all, cycles)
            return true
        }

        @JavascriptInterface
        fun setKeepScreenOn(on: Boolean) {
            runOnUiThread {
                if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface
        fun setNightstandActive(active: Boolean, silenceNotifications: Boolean) {
            runOnUiThread {
                applyImmersiveMode(active)
                if (active) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    if (silenceNotifications) enableCallsOnlyDnd()
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    window.attributes = window.attributes.apply {
                        screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                    }
                    restoreDndIfNeeded()
                }
            }
        }

        @JavascriptInterface
        fun setScreenBrightness(level: Float) {
            runOnUiThread {
                window.attributes = window.attributes.apply {
                    screenBrightness = if (level < 0f) {
                        WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                    } else {
                        level.coerceIn(0.01f, 1.0f)
                    }
                }
            }
        }

        @JavascriptInterface
        fun getNightstandPermissions(): String {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            return JSONObject()
                .put("dnd", nm.isNotificationPolicyAccessGranted)
                .toString()
        }

        @JavascriptInterface
        fun openDndSettings() {
            runOnUiThread {
                runCatching { startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)) }
            }
        }

        @JavascriptInterface
        fun syncGuardConfig(json: String) {
            GuardPrefs.saveConfig(this@MainActivity, json)
            runOnUiThread { requestNotificationPermissionIfNeeded() }
            SleepGuardReceiver.scheduleNextGuardCheck(this@MainActivity)
            SleepGuardReceiver.ensureRepeatingScheduleArmed(this@MainActivity)
            LunaWidgetProvider.updateAll(this@MainActivity)
        }

        @JavascriptInterface
        fun markAlarmSetTonight() {
            GuardPrefs.markAlarmSetTonight(this@MainActivity)
        }

        @JavascriptInterface
        fun getGuardStatus(): String = GuardPrefs.getAutoAlarmSummaryJson(this@MainActivity)

        @JavascriptInterface
        fun cancelAutoAlarms() {
            SleepGuardReceiver.cancelAllAutoAlarms(this@MainActivity, clearFlags = true)
        }

        @JavascriptInterface
        fun testReminderNotification() {
            runOnUiThread { requestNotificationPermissionIfNeeded() }
            val cfg = GuardPrefs.loadConfig(this@MainActivity)
            SleepGuardReceiver.postReminderNotification(this@MainActivity, cfg)
        }

        @JavascriptInterface
        fun testNativeAlarm() {
            SleepGuardReceiver.scheduleTestAlarm(this@MainActivity, 3_000L)
        }

        @JavascriptInterface
        fun getAppVersion(): String {
            return runCatching {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            }.getOrDefault("1.0.0")
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            }
        }

        @JavascriptInterface
        fun canInstallUpdates(): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                packageManager.canRequestPackageInstalls()
            } else {
                true
            }
        }

        @JavascriptInterface
        fun installApkUpdate(url: String) {
            AppUpdater.downloadAndInstall(this@MainActivity, url)
        }

        @JavascriptInterface
        fun isAlarmRinging(): Boolean = AlarmPlaybackService.isRinging

        @JavascriptInterface
        fun stopRingingAlarm() {
            AlarmPlaybackService.stopNow(this@MainActivity, cancelAllFuture = false)
        }

        @JavascriptInterface
        fun canUseFullScreenAlarm(): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.canUseFullScreenIntent()
            } else {
                true
            }
        }

        @JavascriptInterface
        fun openFullScreenAlarmSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                runOnUiThread {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                        Uri.parse("package:$packageName")
                    )
                    runCatching { startActivity(intent) }
                }
            }
        }

        @JavascriptInterface
        fun isIgnoringBatteryOptimizations(): Boolean {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            return pm.isIgnoringBatteryOptimizations(packageName)
        }

        @SuppressLint("BatteryLife")
        @JavascriptInterface
        fun requestIgnoreBatteryOptimizations() {
            runOnUiThread {
                val intent = Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:$packageName")
                )
                runCatching { startActivity(intent) }
            }
        }

        @JavascriptInterface
        fun getAlarmVolumePercent(): Int {
            val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM).coerceAtLeast(1)
            val cur = am.getStreamVolume(AudioManager.STREAM_ALARM)
            return ((cur * 100) / max).coerceIn(0, 100)
        }

        @JavascriptInterface
        fun raiseAlarmVolume() {
            val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM).coerceAtLeast(1)
            val target = ((max * 80) / 100).coerceAtLeast(1)
            runCatching { am.setStreamVolume(AudioManager.STREAM_ALARM, target, AudioManager.FLAG_SHOW_UI) }
        }

        @JavascriptInterface
        fun saveWebState(json: String) {
            GuardPrefs.saveWebState(this@MainActivity, json)
        }

        @JavascriptInterface
        fun loadWebState(): String = GuardPrefs.loadWebState(this@MainActivity)

        @JavascriptInterface
        fun getWakeHistory(): String = GuardPrefs.getWakeHistoryJson(this@MainActivity)

        @JavascriptInterface
        fun pickAlarmTone() {
            runOnUiThread {
                val existing = GuardPrefs.getAlarmToneUri(this@MainActivity)?.let { Uri.parse(it) }
                    ?: android.media.RingtoneManager.getActualDefaultRingtoneUri(
                        this@MainActivity, android.media.RingtoneManager.TYPE_ALARM
                    )
                val intent = Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER).apply {
                    putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE, android.media.RingtoneManager.TYPE_ALARM)
                    putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Select alarm sound")
                    putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                    putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                    if (existing != null) {
                        putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, existing)
                    }
                }
                @Suppress("DEPRECATION")
                runCatching { startActivityForResult(intent, REQ_RINGTONE_PICKER) }
            }
        }

        @JavascriptInterface
        fun getAlarmToneTitle(): String = GuardPrefs.getAlarmToneTitle(this@MainActivity)
    }
}
