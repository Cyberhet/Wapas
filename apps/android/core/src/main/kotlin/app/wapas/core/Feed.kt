package app.wapas.core

import kotlinx.serialization.Serializable
import java.io.File

/** The locally cached intel feed. Only suspicious/high_risk/verified_malicious are distributed. */
@Serializable
data class FeedSnapshot(
    val generatedAt: String? = null,
    val cursor: String? = null,
    val lastSyncAt: String? = null,
    val indicators: List<FeedIndicator> = emptyList(),
)

/** In-memory index over a [FeedSnapshot]; lookups normalise the query first. Used by the call screener. */
class FeedIndex(val snapshot: FeedSnapshot) {
    private val byKey: Map<String, FeedIndicator> = snapshot.indicators.associateBy { key(it.type, it.value) }

    val size get() = byKey.size

    fun match(type: String, value: String): FeedIndicator? {
        val n = Normalize.indicator(type, value) ?: return null
        return byKey[key(type, n)]
    }

    fun match(indicator: Indicator) = match(indicator.type, indicator.value)

    /** Phone used by the call screener: returns the cached entry only when it warrants a warning. */
    fun warningForPhone(rawNumber: String?): FeedIndicator? {
        val hit = rawNumber?.let { match(IndicatorType.PHONE, it) } ?: return null
        return hit.takeIf { Status.isWarning(it.status) }
    }

    companion object {
        private fun key(type: String, value: String) = "$type\u0000$value"

        /**
         * Merge an incremental feed page into a snapshot. Entries are keyed by (type, normalised
         * value); a newer entry replaces the older one. An entry whose status dropped below
         * `suspicious` (e.g. reports aged out or withdrawn) is removed from the cache.
         */
        fun merge(old: FeedSnapshot, page: Feed, syncedAt: String): FeedSnapshot {
            val map = LinkedHashMap<String, FeedIndicator>()
            for (i in old.indicators) map[key(i.type, i.value)] = i
            for (i in page.indicators) {
                val v = Normalize.indicator(i.type, i.value) ?: i.value
                val k = key(i.type, v)
                if (Status.isWarning(i.status)) map[k] = i.copy(value = v) else map.remove(k)
            }
            return FeedSnapshot(
                generatedAt = page.generatedAt ?: old.generatedAt,
                cursor = page.cursor ?: old.cursor,
                lastSyncAt = syncedAt,
                indicators = map.values.toList(),
            )
        }
    }
}

/** Storage for the feed snapshot. The Android app uses [FileFeedStore] in its private files dir. */
interface FeedStore {
    fun load(): FeedSnapshot
    fun save(snapshot: FeedSnapshot)
}

class FileFeedStore(private val file: File) : FeedStore {
    @Volatile private var cached: FeedSnapshot? = null

    override fun load(): FeedSnapshot {
        cached?.let { return it }
        val snap = runCatching {
            if (file.exists()) WapasJson.decodeFromString(FeedSnapshot.serializer(), file.readText()) else FeedSnapshot()
        }.getOrDefault(FeedSnapshot())
        cached = snap
        return snap
    }

    override fun save(snapshot: FeedSnapshot) {
        file.parentFile?.mkdirs()
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(WapasJson.encodeToString(FeedSnapshot.serializer(), snapshot))
        if (!tmp.renameTo(file)) { file.writeText(tmp.readText()); tmp.delete() }
        cached = snapshot
    }
}

class MemoryFeedStore(private var snap: FeedSnapshot = FeedSnapshot()) : FeedStore {
    override fun load() = snap
    override fun save(snapshot: FeedSnapshot) { snap = snapshot }
}
