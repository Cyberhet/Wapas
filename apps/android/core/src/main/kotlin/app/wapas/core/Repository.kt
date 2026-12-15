package app.wapas.core

import java.time.Instant
import java.time.temporal.ChronoUnit

/** Where device credentials live. Android: EncryptedSharedPreferences (Keystore-backed). */
interface CredentialStore {
    fun load(): DeviceCredentials?
    fun save(credentials: DeviceCredentials)
    fun clear()
}

class MemoryCredentialStore(private var creds: DeviceCredentials? = null) : CredentialStore {
    override fun load() = creds
    override fun save(credentials: DeviceCredentials) { creds = credentials }
    override fun clear() { creds = null }
}

/** A message check, labelled with where it ran so the UI can be honest about offline results. */
data class CheckOutcome(val assessment: Assessment, val offline: Boolean, val offlineReason: String? = null)

/** An indicator lookup; when offline, [status] comes from the local feed cache (or `unknown`). */
data class LookupOutcome(val status: IndicatorStatus, val offline: Boolean, val cacheGeneratedAt: String? = null)

class WapasRepository(
    val api: ApiClient,
    private val credentials: CredentialStore,
    private val feedStore: FeedStore,
    private val now: () -> Instant = { Instant.now() },
) {
    @Volatile private var privacyCache: Privacy? = null

    fun credentials(): DeviceCredentials? = credentials.load()
    val isPaired get() = credentials.load() != null

    fun feed(): FeedSnapshot = feedStore.load()
    fun feedIndex(): FeedIndex = FeedIndex(feedStore.load())

    private fun stamp() = now().truncatedTo(ChronoUnit.SECONDS).toString()

    /**
     * A 401 on an authenticated call means the server no longer accepts this device's token
     * (revoked from another device, account deleted, or server data reset). Forget it locally so
     * the app shows "not linked" instead of claiming a link that no longer works.
     */
    private fun <T> ApiResult<T>.forgetTokenOn401(): ApiResult<T> {
        if (this is ApiResult.Err && httpStatus == 401 && credentials.load() != null) {
            credentials.clear()
            privacyCache = null
        }
        return this
    }

    // --- identity ---
    suspend fun createAccount(label: String): ApiResult<DeviceCredentials> =
        api.createAccount(label).also { if (it is ApiResult.Ok) credentials.save(it.value) }

    suspend fun pair(code: String, label: String): ApiResult<DeviceCredentials> =
        api.pair(code, label).also { if (it is ApiResult.Ok) credentials.save(it.value) }

    /** Revoke this device's token on the server (best effort) and forget it locally. */
    suspend fun unpair() {
        credentials.load()?.let { api.logoutThisDevice(it.deviceId) }
        credentials.clear()
        privacyCache = null
    }

    // --- feed ---
    /** Incremental sync using the stored cursor. Keeps the old cache on failure. */
    suspend fun syncFeed(): ApiResult<FeedSnapshot> {
        val old = feedStore.load()
        return when (val r = api.feed(old.cursor).forgetTokenOn401()) {
            is ApiResult.Ok -> {
                val merged = FeedIndex.merge(old, r.value, stamp())
                feedStore.save(merged)
                ApiResult.Ok(merged, r.httpStatus)
            }
            is ApiResult.Err -> r
            is ApiResult.Offline -> r
        }
    }

    // --- analysis ---
    suspend fun checkMessage(text: String, lang: String? = null): CheckOutcome {
        val index = feedIndex()
        return when (val r = api.analyzeMessage(text, lang)) {
            is ApiResult.Ok -> CheckOutcome(r.value, offline = false)
            is ApiResult.Offline -> CheckOutcome(LocalRules.analyze(text) { index.match(it) }, true, r.cause)
            // Server error or rejected input: still give the local result, clearly labelled offline.
            is ApiResult.Err -> CheckOutcome(LocalRules.analyze(text) { index.match(it) }, true, r.message)
        }
    }

    suspend fun lookup(type: String, rawValue: String): LookupOutcome {
        val value = Normalize.indicator(type, rawValue) ?: rawValue.trim()
        val r = api.lookup(type, value)
        if (r is ApiResult.Ok) return LookupOutcome(r.value, offline = false)
        val snap = feedStore.load()
        val hit = FeedIndex(snap).match(type, value)
        val valid = Normalize.indicator(type, rawValue) != null
        val st = IndicatorStatus(
            indicator = Indicator(type, value),
            valid = valid,
            status = hit?.status ?: Status.UNKNOWN,
            reportCount = hit?.reportCount ?: 0,
            explanation = if (hit != null) "From this phone's saved copy of the network list." else
                "Could not reach the network. Not in this phone's saved list — that does not mean it is safe.",
        )
        return LookupOutcome(st, offline = true, cacheGeneratedAt = snap.generatedAt)
    }

    // --- reports, alerts, incidents ---
    suspend fun report(indicator: Indicator, category: String, note: String? = null, incidentId: String? = null,
                       related: List<Indicator>? = null, idempotencyKey: String = java.util.UUID.randomUUID().toString()): ApiResult<ReportResponse> {
        val v = Normalize.indicator(indicator.type, indicator.value) ?: indicator.value
        val req = ReportRequest(Indicator(indicator.type, v), category, Platform.ANDROID, note?.take(500)?.ifBlank { null }, incidentId, related)
        return api.report(req, idempotencyKey).forgetTokenOn401()
    }

    suspend fun privacy(): Privacy? {
        privacyCache?.let { return it }
        if (!isPaired) return null
        val p = api.privacy().forgetTokenOn401().getOrNull() ?: if (isPaired) api.me().forgetTokenOn401().getOrNull()?.privacy else null
        privacyCache = p
        return p
    }

    /** Post a `warning_shown` alert only when paired and the account allows logging encounters. */
    suspend fun recordWarningShown(title: String, indicator: Indicator?, riskLevel: String?): Boolean {
        val p = privacy() ?: return false
        if (!p.logEncounters) return false
        return api.postAlert(AlertRequest("warning_shown", Platform.ANDROID, indicator, riskLevel, title.take(200))).forgetTokenOn401() is ApiResult.Ok
    }

    suspend fun health(): ApiResult<Health> = api.health()

    suspend fun alerts(): ApiResult<AlertList> = api.alerts().forgetTokenOn401()

    /**
     * Create an incident from a checked message and attach the message (OTP-like digits redacted)
     * plus the generated rule-based explanation as evidence.
     */
    suspend fun createIncidentFromMessage(title: String, text: String, assessment: Assessment?): ApiResult<Incident> {
        val indicators = LocalRules.extractIndicators(text).take(20)
        val inc = api.createIncident(IncidentRequest(title.take(200), null, Platform.ANDROID, indicators.ifEmpty { null }, stamp())).forgetTokenOn401()
        if (inc !is ApiResult.Ok) return inc
        val id = inc.value.incidentId
        api.addEvidence(id, EvidenceRequest("message_text", "original", LocalRules.redactOtp(text).take(20_000), stamp()))
        if (assessment != null) {
            val explanation = buildString {
                append("Rule-based check (").append(assessment.engineVersion).append("): level ")
                    .append(assessment.risk.level).append(", score ").append(assessment.risk.score).append('\n')
                assessment.signals.forEach { append("- ").append(it.label).append('\n') }
                append(assessment.disclaimer)
            }
            api.addEvidence(id, EvidenceRequest("note", "generated", explanation.take(20_000), stamp()))
        }
        return inc
    }

    companion object {
        fun recoveryUrl(webBase: String, incidentId: String) =
            "${webBase.trimEnd('/')}/?incident=${java.net.URLEncoder.encode(incidentId, "UTF-8")}#recover"
    }
}
