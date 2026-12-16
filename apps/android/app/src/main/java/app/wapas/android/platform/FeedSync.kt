package app.wapas.android.platform

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import app.wapas.core.ApiResult
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.temporal.ChronoUnit

/** Periodic feed sync via the platform JobScheduler (network-constrained, every 6 h). */
object FeedSync {
    private const val PERIODIC_ID = 4201
    private const val ONE_SHOT_ID = 4202

    fun schedulePeriodic(context: Context) {
        val js = context.getSystemService(JobScheduler::class.java) ?: return
        if (js.getPendingJob(PERIODIC_ID) != null) return
        js.schedule(
            JobInfo.Builder(PERIODIC_ID, ComponentName(context, FeedSyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(6 * 60 * 60 * 1000L, 60 * 60 * 1000L)
                .setPersisted(false)
                .build(),
        )
    }

    /** Sync now in-process (manual "Sync now"). Returns a human-readable result. */
    suspend fun syncNow(): ApiResult<*> {
        val prefs = Graph.prefs
        prefs.lastSyncAttemptAt = Instant.now().truncatedTo(ChronoUnit.SECONDS).toString()
        val r = Graph.repository().syncFeed()
        prefs.lastSyncError = when (r) {
            is ApiResult.Ok -> null
            is ApiResult.Err -> "${r.code}: ${r.message}"
            is ApiResult.Offline -> "offline: ${r.cause}"
        }
        return r
    }
}

class FeedSyncJobService : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var running: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        Graph.ensure(applicationContext)
        running = scope.launch {
            val r = runCatching { FeedSync.syncNow() }.getOrNull()
            jobFinished(params, r !is ApiResult.Ok<*>)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        running?.cancel()
        return true
    }
}
