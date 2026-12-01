package dev.jarno.luna

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.provider.AlarmClock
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

class MainActivity : AppCompatActivity() {
    companion object {
        private const val SITE_URL = "https://jarno-de-coninck.github.io/luna/"
        private const val REQ_NOTIF_PERM = 101
    }

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#07070b")
        window.navigationBarColor = Color.parseColor("#07070b")

        SleepGuardReceiver.ensureChannels(this)
        requestNotificationPermissionIfNeeded()
        SleepGuardReceiver.scheduleNextGuardCheck(this)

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

    private fun isOnline(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    inner class LunaBridge {
        @JavascriptInterface
        fun setAlarm(hour: Int, minute: Int, message: String, skipUi: Boolean): Boolean {
            GuardPrefs.markAlarmSetTonight(this@MainActivity)
            val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
                putExtra(AlarmClock.EXTRA_HOUR, hour)
                putExtra(AlarmClock.EXTRA_MINUTES, minute)
                putExtra(AlarmClock.EXTRA_MESSAGE, message)
                putExtra(AlarmClock.EXTRA_SKIP_UI, skipUi)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            return try {
                runOnUiThread { startActivity(intent) }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun setKeepScreenOn(on: Boolean) {
            runOnUiThread {
                if (on) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun syncGuardConfig(json: String) {
            GuardPrefs.saveConfig(this@MainActivity, json)
            runOnUiThread { requestNotificationPermissionIfNeeded() }
            SleepGuardReceiver.scheduleNextGuardCheck(this@MainActivity)
        }

        @JavascriptInterface
        fun markAlarmSetTonight() {
            GuardPrefs.markAlarmSetTonight(this@MainActivity)
        }

        @JavascriptInterface
        fun getGuardStatus(): String {
            return GuardPrefs.getAutoAlarmSummaryJson(this@MainActivity)
        }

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
        fun getAppVersion(): String {
            return runCatching {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            }.getOrDefault("1.0.0")
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))) }
            }
        }
    }
}
