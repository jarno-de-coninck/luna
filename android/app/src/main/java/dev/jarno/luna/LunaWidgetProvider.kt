package dev.jarno.luna

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject

class LunaWidgetProvider : AppWidgetProvider() {
    companion object {
        fun updateAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, LunaWidgetProvider::class.java))
            if (ids.isEmpty()) return
            for (id in ids) {
                updateOne(ctx, mgr, id)
            }
        }

        private fun updateOne(ctx: Context, mgr: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(ctx.packageName, R.layout.widget_luna)
            val summary = runCatching { JSONObject(GuardPrefs.getAutoAlarmSummaryJson(ctx)) }.getOrNull()
            val active = summary?.optBoolean("autoSetActive", false) == true
            val timeText = summary?.optString("autoTime", "").orEmpty()
            val count = summary?.optInt("autoCount", 0) ?: 0
            val cycles = summary?.optInt("autoCycles", 5) ?: 5
            val cfg = GuardPrefs.loadConfig(ctx)

            if (active && timeText.isNotBlank()) {
                val displayTime = timeText.substringBefore(" - ").trim()
                views.setTextViewText(R.id.widget_time, displayTime)
                val sub = if (count > 1) "$count alarms · $timeText" else "$cycles cycles armed"
                views.setTextViewText(R.id.widget_sub, sub)
            } else {
                views.setTextViewText(R.id.widget_time, "No alarm")
                val target = if (cfg.scheduleOn) cfg.weekdayWake else cfg.deadline
                val parts = target.split(":")
                val dh = parts.getOrNull(0)?.toIntOrNull() ?: 7
                val dm = parts.getOrNull(1)?.toIntOrNull() ?: 30
                val wakeMins = dh * 60 + dm
                val span = (cfg.alarmCount - 1) * cfg.alarmGap
                val bedMins = ((wakeMins - span - 5 * cfg.cycleLen - cfg.latency) % 1440 + 1440) % 1440
                val bedStr = String.format("%02d:%02d", bedMins / 60, bedMins % 60)
                views.setTextViewText(R.id.widget_sub, "Bed $bedStr · tap to set")
            }

            val openPi = PendingIntent.getActivity(
                ctx,
                6100,
                Intent(ctx, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openPi)
            mgr.updateAppWidget(widgetId, views)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        updateAll(context)
    }
}
