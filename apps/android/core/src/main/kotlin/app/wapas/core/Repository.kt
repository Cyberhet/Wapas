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

    fun feed(): FeedSnapshot = synchronized(feedStore) {
        if (isPaired) feedStore.load() else FeedSnapshot()
    }

    fun feedIndex(): FeedIndex = FeedIndex(feed())

    private fun stamp() = now().truncatedTo(ChronoUnit.SECONDS).toString()

    /** Only end the link that made the request, even if the user has since paired again. */
    private fun clearLink(device: DeviceCredentials?) = synchronized(feedStore) {
        if (credentials.load() == device) {
            credentials.clear()
            privacyCache = null
            if (feedStore.load() != FeedSnapshot()) feedStore.save(FeedSnapshot())
        }
    }

    private suspend fun <T> authenticatedCall(call: suspend () -> ApiResult<T>): ApiResult<T> {
        val device = credentials.load()
        val result = call()
        if (result is ApiResult.Err && result.httpStatus == 401 && device != null) clearLink(device)
        return result
    }

    // --- identity ---
    suspend fun createAccount(label: String): ApiResult<DeviceCredentials> =
        api.createAccount(label).also { if (it is ApiResult.Ok) saveLink(it.value) }

    suspend fun pair(code: String, label: String): ApiResult<DeviceCredentials> =
        api.pair(code, label).also { if (it is ApiResult.Ok) saveLink(it.value) }

    private fun saveLink(device: DeviceCredentials) = synchronized(feedStore) {
        // Legacy unlinked installs can still have a snapshot on disk.
        if (feedStore.load() != FeedSnapshot()) feedStore.save(FeedSnapshot())
        privacyCache = null
        credentials.save(device)
    }

    /** Revoke this device's token on the server (best effort) and clear the local link and feed. */
    suspend fun unpair() {
        val device = credentials.load()
        try {
            if (device != null) api.logoutThisDevice(device.deviceId)
        } finally {
            clearLink(device)
        }
    }

    // --- feed ---
    /** Keep the cache on transient failure. Discard responses from a link that has ended. */
    suspend fun syncFeed(): ApiResult<FeedSnapshot> {
        val (device, old) = synchronized(feedStore) {
            val device = credentials.load() ?: return unlinked()
            device to feedStore.load()
        }
        return when (val r = api.feed(old.cursor)) {
            is ApiResult.Ok -> synchronized(feedStore) {
                if (credentials.load() != device) return unlinked()
                val merged = FeedIndex.merge(old, r.value, stamp())
                feedStore.save(merged)
                ApiResult.Ok(merged, r.httpStatus)
            }
            is ApiResult.Err -> {
                if (r.httpStatus == 401) clearLink(device)
                r
            }
            is ApiResult.Offline -> r
        }
    }

    private fun unlinked() = ApiResult.Err(401, "unauthorized", "Device is not linked.")

    // --- analysis ---
    suspend fun checkMessage(text: String, lang: String? = null): CheckOutcome {
        return when (val r = api.analyzeMessage(text, lang)) {
            is ApiResult.Ok -> CheckOutcome(r.value, offline = false)
            is ApiResult.Offline -> CheckOutcome(LocalRules.analyze(text, feedIndex()::match), true, r.cause)
            // Server error or rejected input: still give the local result, clearly labelled offline.
            is ApiResult.Err -> CheckOutcome(LocalRules.analyze(text, feedIndex()::match), true, r.message)
        }
    }

    suspend fun lookup(type: String, rawValue: String): LookupOutcome {
        val value = Normalize.indicator(type, rawValue) ?: rawValue.trim()
        val r = api.lookup(type, value)
        if (r is ApiResult.Ok) return LookupOutcome(r.value, offline = false)
        val snap = feed()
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
        return authenticatedCall { api.report(req, idempotencyKey) }
    }

    /**
     * Submits a community report with an optional private screenshot attached via the existing
     * `POST /v1/incidents` and `POST /v1/incidents/{id}/evidence` endpoints.
     * When [screenshot] and [alreadyUploadedIncidentId] are both null, executes [report] unchanged.
     */
    suspend fun submitReportWithOptionalScreenshot(
        indicator: Indicator,
        category: String,
        note: String? = null,
        existingIncidentId: String? = null,
        alreadyUploadedIncidentId: String? = null,
        alreadyCreatedNewIncident: Boolean = false,
        screenshot: ScreenshotPayload? = null,
        related: List<Indicator>? = null,
        reportIdempotencyKey: String = java.util.UUID.randomUUID().toString(),
        incidentIdempotencyKey: String = java.util.UUID.randomUUID().toString(),
        evidenceIdempotencyKey: String = java.util.UUID.randomUUID().toString(),
    ): ReportSubmissionResult {
        if (screenshot == null && alreadyUploadedIncidentId == null) {
            return when (val r = report(indicator, category, note, existingIncidentId, related, reportIdempotencyKey)) {
                is ApiResult.Ok -> ReportSubmissionResult.Success(r.value, screenshotAttached = false, incidentId = existingIncidentId)
                else -> ReportSubmissionResult.ReportFailed(r)
            }
        }

        val v = Normalize.indicator(indicator.type, indicator.value) ?: indicator.value
        var targetIncidentId = alreadyUploadedIncidentId
        var createdNewIncident = alreadyCreatedNewIncident

        if (targetIncidentId == null && screenshot != null) {
            val valid = ScreenshotEvidence.validate(screenshot.bytes, screenshot.mimeType)
            if (valid !is ScreenshotEvidence.Validation.Valid) {
                return ReportSubmissionResult.EvidenceFailed(ApiResult.Err(400, "invalid_image", "Invalid screenshot image."))
            }
            if (existingIncidentId != null) {
                targetIncidentId = existingIncidentId
                createdNewIncident = false
            } else {
                val inc = authenticatedCall {
                    api.createIncident(
                        IncidentRequest(
                            title = "Report evidence: ${indicator.type} $v".take(200),
                            sourcePlatform = Platform.ANDROID,
                            indicators = listOf(Indicator(indicator.type, v)),
                            occurredAt = stamp(),
                        ),
                        incidentIdempotencyKey,
                    )
                }
                if (inc !is ApiResult.Ok) return ReportSubmissionResult.EvidenceFailed(inc)
                targetIncidentId = inc.value.incidentId
                createdNewIncident = true
            }

            val b64 = java.util.Base64.getEncoder().encodeToString(screenshot.bytes)
            val evd = authenticatedCall {
                api.addEvidence(
                    targetIncidentId,
                    EvidenceRequest(
                        kind = "screenshot",
                        origin = "original",
                        contentBase64 = b64,
                        mimeType = valid.mimeType,
                        capturedAt = stamp(),
                        sourcePlatform = Platform.ANDROID,
                    ),
                    evidenceIdempotencyKey,
                )
            }
            if (evd !is ApiResult.Ok) {
                if (createdNewIncident) {
                    runCatching { api.deleteIncident(targetIncidentId) }
                }
                return ReportSubmissionResult.EvidenceFailed(evd)
            }
        }

        val rep = report(indicator, category, note, targetIncidentId, related, reportIdempotencyKey)
        if (rep !is ApiResult.Ok) {
            return ReportSubmissionResult.ReportFailedAfterEvidence(rep, targetIncidentId!!, createdNewIncident)
        }
        if (rep.value.duplicate) {
            if (createdNewIncident && targetIncidentId != null) {
                runCatching { api.deleteIncident(targetIncidentId) }
            }
            return ReportSubmissionResult.Success(rep.value, screenshotAttached = false, incidentId = null)
        }
        return ReportSubmissionResult.Success(rep.value, screenshotAttached = true, incidentId = targetIncidentId)
    }

    suspend fun privacy(): Privacy? {
        privacyCache?.let { return it }
        if (!isPaired) return null
        val p = authenticatedCall { api.privacy() }.getOrNull() ?: if (isPaired) authenticatedCall { api.me() }.getOrNull()?.privacy else null
        privacyCache = p
        return p
    }

    /** Post a `warning_shown` alert only when paired and the account allows logging encounters. */
    suspend fun recordWarningShown(title: String, indicator: Indicator?, riskLevel: String?): Boolean {
        val p = privacy() ?: return false
        if (!p.logEncounters) return false
        return authenticatedCall { api.postAlert(AlertRequest("warning_shown", Platform.ANDROID, indicator, riskLevel, title.take(200))) } is ApiResult.Ok
    }

    suspend fun health(): ApiResult<Health> = api.health()

    suspend fun alerts(): ApiResult<AlertList> = authenticatedCall { api.alerts() }

    /**
     * Create an incident from a checked message and attach the message (OTP-like digits redacted)
     * plus the generated rule-based explanation as evidence.
     */
    suspend fun createIncidentFromMessage(title: String, text: String, assessment: Assessment?): ApiResult<Incident> {
        val indicators = LocalRules.extractIndicators(text).take(20)
        val inc = authenticatedCall {
            api.createIncident(IncidentRequest(title.take(200), null, Platform.ANDROID, indicators.ifEmpty { null }, stamp()))
        }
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
