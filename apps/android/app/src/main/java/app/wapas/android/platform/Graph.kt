package app.wapas.android.platform

import android.content.Context
import app.wapas.core.ApiClient
import app.wapas.core.FileFeedStore
import app.wapas.core.WapasRepository
import java.io.File

/** Tiny service locator; created in [app.wapas.android.WapasApplication.onCreate]. */
object Graph {
    lateinit var prefs: AppPrefs
        private set
    lateinit var credentials: KeystoreCredentialStore
        private set
    lateinit var feedStore: FileFeedStore
        private set
    @Volatile private var repo: WapasRepository? = null
    @Volatile private var repoBase: String? = null

    fun init(context: Context) {
        val app = context.applicationContext
        prefs = AppPrefs(app)
        credentials = KeystoreCredentialStore(app)
        feedStore = FileFeedStore(File(app.filesDir, "intel_feed.json"))
    }

    fun ensure(context: Context) {
        if (!::prefs.isInitialized) init(context)
    }

    /** Repository bound to the current API base URL (rebuilt if the user changes it). */
    @Synchronized
    fun repository(): WapasRepository {
        val base = prefs.apiBase
        val r = repo
        if (r != null && repoBase == base) return r
        val creds = credentials
        val fresh = WapasRepository(ApiClient(base, { creds.load()?.deviceToken }), creds, feedStore)
        repo = fresh
        repoBase = base
        return fresh
    }
}
