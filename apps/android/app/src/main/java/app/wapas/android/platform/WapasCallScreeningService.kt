package app.wapas.android.platform

import android.telecom.Call
import android.telecom.CallScreeningService
import app.wapas.core.FeedIndex
import app.wapas.core.Indicator
import app.wapas.core.IndicatorType
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Screens incoming calls against the LOCAL cached feed only. No network in the screening path,
 * no audio access, and calls are always allowed through (never auto-blocked). For a
 * suspicious / high_risk / verified_malicious number an explainable notification is posted.
 */
class WapasCallScreeningService : CallScreeningService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onScreenCall(details: Call.Details) {
        // Always allow: we only warn.
        respondToCall(details, CallResponse.Builder().build())
        if (details.callDirection != Call.Details.DIRECTION_INCOMING) return
        val number = details.handle?.schemeSpecificPart ?: return
        Graph.ensure(applicationContext)
        if (!Graph.prefs.callWarnings) return
        val hit = try {
            FeedIndex(Graph.feedStore.load()).warningForPhone(number)
        } catch (e: Exception) {
            null
        } ?: return
        val shown = Notifier.callWarning(applicationContext, number, hit)
        if (shown) {
            // After the call was answered/allowed, and only if the account allows it.
            scope.launch {
                runCatching {
                    Graph.repository().recordWarningShown(
                        "Incoming call from a number marked ${hit.status}",
                        Indicator(IndicatorType.PHONE, hit.value),
                        null,
                    )
                }
            }
        }
    }
}
