package dev.jarno.luna

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList

data class NightNotif(
    val key: String,
    val app: String,
    val title: String,
    val time: String
)

class LunaNotifListener : NotificationListenerService() {
    companion object {
        private val items = CopyOnWriteArrayList<NightNotif>()
        @Volatile
        var captureEnabled: Boolean = false
        @Volatile
        var onUpdate: ((String) -> Unit)? = null

        fun clear() {
            items.clear()
            onUpdate?.invoke("[]")
        }

        fun toJson(): String {
            val arr = JSONArray()
            for (n in items.take(3)) {
                arr.put(
                    JSONObject()
                        .put("key", n.key)
                        .put("app", n.app)
                        .put("title", n.title)
                        .put("time", n.time)
                )
            }
            return arr.toString()
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (!captureEnabled || sbn == null) return
        if (sbn.packageName == packageName) return
        if (sbn.isOngoing) return
        val notif = sbn.notification ?: return
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val extras = notif.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val summary = if (title.isNotEmpty()) title else text
        if (summary.isEmpty()) return

        val appLabel = runCatching {
            val info = packageManager.getApplicationInfo(sbn.packageName, 0)
            packageManager.getApplicationLabel(info).toString()
        }.getOrDefault(sbn.packageName.substringAfterLast('.'))

        val entry = NightNotif(
            key = sbn.key,
            app = appLabel.take(24),
            title = summary.take(42),
            time = GuardPrefs.formatHM(System.currentTimeMillis())
        )

        items.removeAll { it.key == entry.key }
        items.add(0, entry)
        while (items.size > 4) items.removeAt(items.lastIndex)
        onUpdate?.invoke(toJson())
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        if (sbn == null) return
        if (items.removeAll { it.key == sbn.key }) {
            onUpdate?.invoke(toJson())
        }
    }
}
