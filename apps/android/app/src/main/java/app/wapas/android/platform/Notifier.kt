package app.wapas.android.platform

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import app.wapas.android.R
import app.wapas.core.FeedIndicator
import app.wapas.core.Status

object Notifier {
    const val CHANNEL_CALLS = "call_warnings"
    const val EXTRA_LOOKUP_PHONE = "app.wapas.android.extra.LOOKUP_PHONE"

    fun createChannels(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val ch = NotificationChannel(CHANNEL_CALLS, context.getString(R.string.channel_calls), NotificationManager.IMPORTANCE_HIGH)
        ch.description = context.getString(R.string.channel_calls_desc)
        nm.createNotificationChannel(ch)
    }

    fun statusLabel(context: Context, status: String): String = context.getString(
        when (status) {
            Status.NO_KNOWN_REPORTS -> R.string.status_no_known_reports
            Status.UNVERIFIED_REPORT -> R.string.status_unverified_report
            Status.SUSPICIOUS -> R.string.status_suspicious
            Status.HIGH_RISK -> R.string.status_high_risk
            Status.VERIFIED_MALICIOUS -> R.string.status_verified_malicious
            else -> R.string.status_unknown
        },
    )

    /**
     * Explainable call warning: which list, what status, how many reports, and that reports are
     * claims. Never says the call was blocked (it wasn't).
     */
    fun callWarning(context: Context, number: String, hit: FeedIndicator): Boolean {
        if (!ProtectionStatus.notificationsAllowed(context)) return false
        val nm = context.getSystemService(NotificationManager::class.java) ?: return false
        val label = statusLabel(context, hit.status)
        val title = context.getString(R.string.call_warning_title, label)
        val why = if (hit.status == Status.VERIFIED_MALICIOUS) {
            context.getString(R.string.call_warning_body_verified, number)
        } else {
            context.getString(R.string.call_warning_body_reports, number, hit.reportCount)
        }
        val body = why + "\n" + context.getString(R.string.call_warning_advice)
        val open = Intent().setClassName(context.packageName, "app.wapas.android.MainActivity")
            .putExtra(EXTRA_LOOKUP_PHONE, number)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(context, number.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setContentTitle(title)
            .setContentText(why)
            .setStyle(Notification.BigTextStyle().bigText(body))
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build()
        nm.notify(number.hashCode(), n)
        return true
    }
}
