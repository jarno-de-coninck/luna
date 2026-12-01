package dev.jarno.luna

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

object AppUpdater {
    private val downloading = AtomicBoolean(false)

    fun downloadAndInstall(activity: MainActivity, apkUrl: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            activity.notifyUpdateProgress(0, "permission")
            activity.runOnUiThread {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")
                )
                runCatching { activity.startActivity(intent) }
            }
            return
        }

        if (!downloading.compareAndSet(false, true)) return

        Thread {
            try {
                activity.notifyUpdateProgress(0, "downloading")
                val dir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val outFile = File(dir, "luna.apk")
                if (outFile.exists()) outFile.delete()

                val conn = openFollowingRedirects(apkUrl)
                val total = conn.contentLengthLong
                var downloaded = 0L
                var lastPct = -1

                conn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            output.write(buf, 0, read)
                            downloaded += read
                            if (total > 0) {
                                val pct = ((downloaded * 100) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    activity.notifyUpdateProgress(pct, "downloading")
                                }
                            }
                        }
                        output.flush()
                    }
                }
                conn.disconnect()

                activity.notifyUpdateProgress(100, "installing")
                val apkUri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    outFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.runOnUiThread {
                    runCatching { activity.startActivity(installIntent) }
                }
            } catch (_: Exception) {
                activity.notifyUpdateProgress(0, "error")
            } finally {
                downloading.set(false)
            }
        }.start()
    }

    private fun openFollowingRedirects(startUrl: String): HttpURLConnection {
        var current = startUrl
        repeat(6) {
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15_000
                readTimeout = 30_000
                setRequestProperty("User-Agent", "luna-android")
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val loc = conn.getHeaderField("Location")
                conn.disconnect()
                if (loc.isNullOrBlank()) throw IllegalStateException("Empty redirect")
                current = URL(URL(current), loc).toString()
            } else if (code in 200..299) {
                return conn
            } else {
                conn.disconnect()
                throw IllegalStateException("HTTP $code")
            }
        }
        throw IllegalStateException("Too many redirects")
    }
}
