package app.wapas.android

import android.app.Application
import app.wapas.android.platform.FeedSync
import app.wapas.android.platform.Graph
import app.wapas.android.platform.Notifier

class WapasApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        Graph.init(this)
        Notifier.createChannels(this)
        runCatching { FeedSync.schedulePeriodic(this) }
    }
}
