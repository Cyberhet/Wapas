package app.wapas.android.platform

import android.Manifest
import android.app.NotificationManager
import android.app.role.RoleManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

/**
 * Real, current permission/role state. Protection is only reported as active when every
 * requirement for it is actually met.
 */
data class ProtectionStatus(
    val screeningRoleAvailable: Boolean,
    val screeningRoleHeld: Boolean,
    val notificationsAllowed: Boolean,
    val callWarningsEnabled: Boolean,
    val feedEntries: Int,
    val paired: Boolean,
) {
    /** Call warnings can actually reach the user. */
    val callProtectionActive: Boolean
        get() = screeningRoleHeld && notificationsAllowed && callWarningsEnabled

    /** Active but with an empty local list: nothing to match against yet. */
    val callProtectionNeedsFeed: Boolean get() = callProtectionActive && feedEntries == 0

    companion object {
        fun read(context: Context): ProtectionStatus {
            Graph.ensure(context)
            val rm = context.getSystemService(RoleManager::class.java)
            val available = rm?.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) == true
            val held = available && rm?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
            return ProtectionStatus(
                screeningRoleAvailable = available,
                screeningRoleHeld = held,
                notificationsAllowed = notificationsAllowed(context),
                callWarningsEnabled = Graph.prefs.callWarnings,
                feedEntries = Graph.repository().feed().indicators.size,
                paired = Graph.credentials.load() != null,
            )
        }

        fun notificationsAllowed(context: Context): Boolean {
            val nm = context.getSystemService(NotificationManager::class.java) ?: return false
            if (!nm.areNotificationsEnabled()) return false
            if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) return false
            return true
        }
    }
}
