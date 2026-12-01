package dev.jarno.luna

import android.content.Context
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

data class GuardConfig(
    val guardEnabled: Boolean = true,
    val reminderEnabled: Boolean = true,
    val startHour: Int = 23,
    val idleMins: Int = 60,
    val latency: Int = 15,
    val cycleLen: Int = 90,
    val deadlineOn: Boolean = false,
    val deadline: String = "07:30",
    val alarmCount: Int = 1,
    val alarmGap: Int = 3
)

data class OptimalWakeResult(
    val wakeMs: Long,
    val cycles: Int,
    val formatted: String
)

object GuardPrefs {
    private const val PREFS = "luna_guard_prefs"

    private fun sp(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun saveConfig(ctx: Context, jsonStr: String): GuardConfig {
        val j = runCatching { JSONObject(jsonStr) }.getOrNull() ?: JSONObject()
        val cfg = GuardConfig(
            guardEnabled = j.optBoolean("guardEnabled", true),
            reminderEnabled = j.optBoolean("reminderEnabled", true),
            startHour = j.optInt("startHour", 23).coerceIn(20, 23),
            idleMins = j.optInt("idleMins", 60).coerceIn(15, 240),
            latency = j.optInt("latency", 15).coerceIn(0, 45),
            cycleLen = j.optInt("cycleLen", 90).coerceIn(80, 105),
            deadlineOn = j.optBoolean("deadlineOn", false),
            deadline = j.optString("deadline", "07:30"),
            alarmCount = j.optInt("alarmCount", 1).coerceIn(1, 7),
            alarmGap = j.optInt("alarmGap", 3).coerceIn(1, 15)
        )
        sp(ctx).edit()
            .putBoolean("guardEnabled", cfg.guardEnabled)
            .putBoolean("reminderEnabled", cfg.reminderEnabled)
            .putInt("startHour", cfg.startHour)
            .putInt("idleMins", cfg.idleMins)
            .putInt("latency", cfg.latency)
            .putInt("cycleLen", cfg.cycleLen)
            .putBoolean("deadlineOn", cfg.deadlineOn)
            .putString("deadline", cfg.deadline)
            .putInt("alarmCount", cfg.alarmCount)
            .putInt("alarmGap", cfg.alarmGap)
            .apply()
        return cfg
    }

    fun loadConfig(ctx: Context): GuardConfig {
        val p = sp(ctx)
        return GuardConfig(
            guardEnabled = p.getBoolean("guardEnabled", true),
            reminderEnabled = p.getBoolean("reminderEnabled", true),
            startHour = p.getInt("startHour", 23),
            idleMins = p.getInt("idleMins", 60),
            latency = p.getInt("latency", 15),
            cycleLen = p.getInt("cycleLen", 90),
            deadlineOn = p.getBoolean("deadlineOn", false),
            deadline = p.getString("deadline", "07:30") ?: "07:30",
            alarmCount = p.getInt("alarmCount", 1),
            alarmGap = p.getInt("alarmGap", 3)
        )
    }

    // Night key shifts day boundary to 06:00 so 23:30 and 01:30 share the same night
    fun currentNightKey(nowMs: Long = System.currentTimeMillis()): String {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMs - 6L * 3600L * 1000L
        }
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        )
    }

    fun markAlarmSetTonight(ctx: Context) {
        sp(ctx).edit()
            .putString("lastArmedNight", currentNightKey())
            .putLong("idleStartMs", 0L)
            .apply()
    }

    fun clearActiveAlarmDisplay(ctx: Context) {
        sp(ctx).edit()
            .remove("autoAlarmTime")
            .remove("autoAlarmCycles")
            .remove("autoAlarmNight")
            .putInt("autoAlarmCount", 0)
            .putLong("autoAlarmEndMs", 0L)
            .apply()
    }

    fun clearAlarmSetTonight(ctx: Context) {
        sp(ctx).edit()
            .remove("lastArmedNight")
            .remove("autoAlarmTime")
            .remove("autoAlarmCycles")
            .remove("autoAlarmNight")
            .putInt("autoAlarmCount", 0)
            .putLong("autoAlarmEndMs", 0L)
            .apply()
    }

    fun isAlarmSetTonight(ctx: Context): Boolean {
        return sp(ctx).getString("lastArmedNight", null) == currentNightKey()
    }

    fun getIdleStartMs(ctx: Context): Long = sp(ctx).getLong("idleStartMs", 0L)

    fun setIdleStartMs(ctx: Context, ms: Long) {
        sp(ctx).edit().putLong("idleStartMs", ms).apply()
    }

    fun markRemindedTonight(ctx: Context) {
        sp(ctx).edit().putString("lastRemindedNight", currentNightKey()).apply()
    }

    fun wasRemindedTonight(ctx: Context): Boolean {
        return sp(ctx).getString("lastRemindedNight", null) == currentNightKey()
    }

    fun saveAutoAlarmInfo(ctx: Context, timeText: String, cycles: Int, count: Int, endMs: Long) {
        sp(ctx).edit()
            .putString("autoAlarmTime", timeText)
            .putInt("autoAlarmCycles", cycles)
            .putInt("autoAlarmCount", count)
            .putLong("autoAlarmEndMs", endMs)
            .putString("autoAlarmNight", currentNightKey())
            .apply()
    }

    fun getAutoAlarmSummaryJson(ctx: Context): String {
        val p = sp(ctx)
        val count = p.getInt("autoAlarmCount", 0)
        val endMs = p.getLong("autoAlarmEndMs", 0L)
        val stillFuture = endMs > System.currentTimeMillis() - 60_000L
        val activeTonight = count > 0 && stillFuture
        val obj = JSONObject()
        obj.put("armedTonight", isAlarmSetTonight(ctx))
        obj.put("autoSetActive", activeTonight)
        obj.put("autoTime", if (activeTonight) p.getString("autoAlarmTime", "") else "")
        obj.put("autoCycles", if (activeTonight) p.getInt("autoAlarmCycles", 0) else 0)
        obj.put("autoCount", if (activeTonight) count else 0)
        return obj.toString()
    }

    fun saveAlarmTone(ctx: Context, uri: String, title: String) {
        sp(ctx).edit()
            .putString("alarmToneUri", uri)
            .putString("alarmToneTitle", title)
            .apply()
    }

    fun getAlarmToneUri(ctx: Context): String? = sp(ctx).getString("alarmToneUri", null)

    fun getAlarmToneTitle(ctx: Context): String = sp(ctx).getString("alarmToneTitle", null) ?: "OnePlus Default"

    fun formatHM(ms: Long): String {
        val cal = Calendar.getInstance().apply { timeInMillis = ms }
        return String.format(Locale.US, "%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
    }

    fun computeOptimalWake(sleepStartMs: Long, cfg: GuardConfig): OptimalWakeResult {
        val fallAsleepMs = sleepStartMs + cfg.latency * 60_000L
        var cycles = 5
        var wakeMs = fallAsleepMs + cycles * cfg.cycleLen * 60_000L

        if (cfg.deadlineOn) {
            val parts = cfg.deadline.split(":")
            val dh = parts.getOrNull(0)?.toIntOrNull() ?: 7
            val dm = parts.getOrNull(1)?.toIntOrNull() ?: 30
            val dead = Calendar.getInstance().apply {
                timeInMillis = sleepStartMs
                set(Calendar.HOUR_OF_DAY, dh)
                set(Calendar.MINUTE, dm)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (timeInMillis <= sleepStartMs + 30 * 60_000L) {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
            }
            val availMins = ((dead.timeInMillis - fallAsleepMs) / 60_000L).toInt()
            cycles = (availMins / cfg.cycleLen).coerceAtLeast(1)
            val candidate = fallAsleepMs + cycles * cfg.cycleLen * 60_000L
            wakeMs = if (candidate <= dead.timeInMillis) candidate else dead.timeInMillis
        }

        // Guard against any past timestamp
        val now = System.currentTimeMillis()
        if (wakeMs <= now + 60_000L) {
            wakeMs = now + cfg.cycleLen * 60_000L
            cycles = 1
        }
        return OptimalWakeResult(wakeMs, cycles, formatHM(wakeMs))
    }
}
