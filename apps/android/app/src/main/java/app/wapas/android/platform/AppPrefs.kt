package app.wapas.android.platform

import android.content.Context
import android.content.SharedPreferences
import app.wapas.android.BuildConfig

/** Non-secret settings. The device token is NOT stored here (see [KeystoreCredentialStore]). */
class AppPrefs(context: Context) {
    private val p: SharedPreferences = context.getSharedPreferences("wapas_settings", Context.MODE_PRIVATE)

    var apiBaseOverride: String?
        get() = p.getString(KEY_API, null)?.takeIf { it.isNotBlank() }
        set(v) { p.edit().putString(KEY_API, v?.trim()?.trimEnd('/')).apply() }

    var webBaseOverride: String?
        get() = p.getString(KEY_WEB, null)?.takeIf { it.isNotBlank() }
        set(v) { p.edit().putString(KEY_WEB, v?.trim()?.trimEnd('/')).apply() }

    val apiBase: String get() = apiBaseOverride ?: BuildConfig.API_BASE_URL
    val webBase: String get() = webBaseOverride ?: BuildConfig.WEB_BASE_URL

    /** Call warnings on by default; turning them off is the user's choice. */
    var callWarnings: Boolean
        get() = p.getBoolean(KEY_CALL_WARN, true)
        set(v) { p.edit().putBoolean(KEY_CALL_WARN, v).apply() }

    var onboarded: Boolean
        get() = p.getBoolean(KEY_ONBOARDED, false)
        set(v) { p.edit().putBoolean(KEY_ONBOARDED, v).apply() }

    var lastSyncError: String?
        get() = p.getString(KEY_SYNC_ERR, null)
        set(v) { p.edit().putString(KEY_SYNC_ERR, v).apply() }

    var lastSyncAttemptAt: String?
        get() = p.getString(KEY_SYNC_ATTEMPT, null)
        set(v) { p.edit().putString(KEY_SYNC_ATTEMPT, v).apply() }

    private companion object {
        const val KEY_API = "api_base"
        const val KEY_WEB = "web_base"
        const val KEY_CALL_WARN = "call_warnings"
        const val KEY_ONBOARDED = "onboarded"
        const val KEY_SYNC_ERR = "last_sync_error"
        const val KEY_SYNC_ATTEMPT = "last_sync_attempt"
    }
}
