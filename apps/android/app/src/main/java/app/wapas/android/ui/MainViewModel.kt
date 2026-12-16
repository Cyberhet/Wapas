package app.wapas.android.ui

import android.app.Application
import android.net.Uri
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.wapas.android.R
import app.wapas.android.platform.FeedSync
import app.wapas.android.platform.Graph
import app.wapas.android.platform.ProtectionStatus
import app.wapas.android.platform.ScreenshotLoadResult
import app.wapas.android.platform.ScreenshotProcessor
import app.wapas.android.platform.SelectedScreenshot
import app.wapas.core.Alert
import app.wapas.core.ApiResult
import app.wapas.core.CheckOutcome
import app.wapas.core.FeedSnapshot
import app.wapas.core.Indicator
import app.wapas.core.IndicatorType
import app.wapas.core.LookupOutcome
import app.wapas.core.Normalize
import app.wapas.core.ReportSubmissionResult
import app.wapas.core.RiskLevel
import app.wapas.core.ScreenshotPayload
import app.wapas.core.UpiPayment
import app.wapas.core.UpiUri
import app.wapas.core.WapasRepository
import kotlinx.coroutines.launch
import java.util.UUID

enum class Tab { Home, Check, Lookup, Network, Help }

/** A pending "Report to the network" dialog. Idempotency keys are fixed per dialog so retries never double-count. */
data class ReportDraft(
    val indicator: Indicator,
    val idempotencyKey: String = UUID.randomUUID().toString(),
    val incidentIdempotencyKey: String = UUID.randomUUID().toString(),
    val evidenceIdempotencyKey: String = UUID.randomUUID().toString(),
    val uploadedIncidentId: String? = null,
    val createdNewIncident: Boolean = false,
)

class MainViewModel(app: Application) : AndroidViewModel(app) {
    init { Graph.ensure(app) }
    private val repo: WapasRepository get() = Graph.repository()
    private fun str(id: Int, vararg args: Any) = getApplication<Application>().getString(id, *args)

    var tab by mutableStateOf(Tab.Home)

    // --- status ---
    var protection by mutableStateOf(ProtectionStatus.read(app))
        private set
    var feed by mutableStateOf(FeedSnapshot())
        private set
    var syncing by mutableStateOf(false)
        private set
    var syncError by mutableStateOf<String?>(null)
        private set
    var lastSyncAttempt by mutableStateOf<String?>(null)
        private set

    fun refreshStatus() {
        protection = ProtectionStatus.read(getApplication())
        feed = Graph.repository().feed()
        syncError = Graph.prefs.lastSyncError
        lastSyncAttempt = Graph.prefs.lastSyncAttemptAt
        paired = Graph.credentials.load() != null
    }

    fun syncNow() {
        if (syncing) return
        syncing = true
        viewModelScope.launch {
            runCatching { FeedSync.syncNow() }
            syncing = false
            refreshStatus()
        }
    }

    // --- message check ---
    var messageText by mutableStateOf("")
    var checking by mutableStateOf(false)
        private set
    var checkOutcome by mutableStateOf<CheckOutcome?>(null)
        private set

    fun checkMessage() {
        val text = messageText.trim()
        if (text.isEmpty() || checking) return
        checking = true
        incidentInfo = null
        viewModelScope.launch {
            val out = repo.checkMessage(text, if (isHindi()) "hi" else "en")
            checkOutcome = out
            checking = false
            if (out.assessment.risk.level == RiskLevel.HIGH || out.assessment.risk.level == RiskLevel.MEDIUM) {
                runCatching { repo.recordWarningShown("Message check: ${out.assessment.risk.level} risk", null, out.assessment.risk.level) }
            }
        }
    }

    fun clearMessage() {
        messageText = ""
        checkOutcome = null
        incidentInfo = null
    }

    // --- lookup / payment ---
    var lookupType by mutableStateOf(IndicatorType.PHONE)
    var lookupInput by mutableStateOf("")
    var lookingUp by mutableStateOf(false)
        private set
    var lookupOutcome by mutableStateOf<LookupOutcome?>(null)
        private set
    var lookupError by mutableStateOf<String?>(null)
        private set
    var payment by mutableStateOf<UpiPayment?>(null)
        private set

    fun prefillLookup(type: String, value: String) {
        lookupType = type
        lookupInput = value
        lookupOutcome = null
        payment = null
        tab = Tab.Lookup
        lookup()
    }

    fun lookup() {
        val raw = lookupInput.trim()
        if (raw.isEmpty() || lookingUp) return
        lookupError = null
        payment = null
        var type = lookupType
        var value = raw
        UpiUri.parse(raw)?.let { p ->
            payment = p
            type = IndicatorType.UPI
            value = p.payeeAddress
            lookupType = IndicatorType.UPI
        }
        if (raw.startsWith("upi://", ignoreCase = true) && payment == null) {
            lookupError = str(R.string.lookup_bad_upi_link)
            return
        }
        if (Normalize.indicator(type, value) == null) {
            Normalize.guessType(raw)?.takeIf { it != type && payment == null }?.let { guessed ->
                if (Normalize.indicator(guessed, raw) != null) { type = guessed; lookupType = guessed }
            }
        }
        if (Normalize.indicator(type, value) == null) {
            lookupError = str(R.string.lookup_invalid)
            lookupOutcome = null
            return
        }
        lookingUp = true
        viewModelScope.launch {
            lookupOutcome = repo.lookup(type, value)
            lookingUp = false
        }
    }

    // --- report ---
    var reportDraft by mutableStateOf<ReportDraft?>(null)
        private set
    var reportBusy by mutableStateOf(false)
        private set
    var reportResult by mutableStateOf<String?>(null)
        private set
    var reportError by mutableStateOf<String?>(null)
        private set
    var reportScreenshot by mutableStateOf<SelectedScreenshot?>(null)
        private set
    var reportScreenshotProcessing by mutableStateOf(false)
        private set
    var reportScreenshotError by mutableStateOf<String?>(null)
        private set
    var reportEvidenceUploadFailed by mutableStateOf(false)
        private set

    fun startReport(indicator: Indicator) {
        reportResult = null
        reportError = null
        reportScreenshot = null
        reportScreenshotProcessing = false
        reportScreenshotError = null
        reportEvidenceUploadFailed = false
        reportDraft = ReportDraft(indicator)
    }

    fun dismissReport() {
        reportDraft = null
        reportResult = null
        reportError = null
        reportScreenshot = null
        reportScreenshotProcessing = false
        reportScreenshotError = null
        reportEvidenceUploadFailed = false
    }

    fun selectReportScreenshot(uri: Uri?) {
        if (uri == null || reportBusy) return
        reportScreenshotProcessing = true
        reportScreenshotError = null
        reportEvidenceUploadFailed = false
        reportError = null
        viewModelScope.launch {
            when (val res = ScreenshotProcessor.process(getApplication(), uri)) {
                is ScreenshotLoadResult.Ok -> {
                    reportScreenshot = res.screenshot
                    reportDraft = reportDraft?.copy(
                        uploadedIncidentId = null,
                        createdNewIncident = false,
                        evidenceIdempotencyKey = UUID.randomUUID().toString(),
                    )
                }
                is ScreenshotLoadResult.Err -> {
                    reportScreenshotError = str(
                        when (res.reason) {
                            ScreenshotLoadResult.Reason.UNSUPPORTED_FORMAT -> R.string.evidence_err_format
                            ScreenshotLoadResult.Reason.TOO_LARGE -> R.string.evidence_err_size
                            ScreenshotLoadResult.Reason.CORRUPTED -> R.string.evidence_err_invalid
                            ScreenshotLoadResult.Reason.UNREADABLE -> R.string.evidence_err_unreadable
                        },
                    )
                }
            }
            reportScreenshotProcessing = false
        }
    }

    fun removeReportScreenshot() {
        if (reportBusy) return
        reportScreenshot = null
        reportScreenshotError = null
        reportEvidenceUploadFailed = false
        reportError = null
        reportDraft = reportDraft?.copy(
            uploadedIncidentId = null,
            createdNewIncident = false,
            evidenceIdempotencyKey = UUID.randomUUID().toString(),
        )
    }

    private fun formatReportError(r: ApiResult<*>): String = when (r) {
        is ApiResult.Err -> if (r.httpStatus == 401) str(R.string.err_unauthorized) else if (r.httpStatus == 429) str(R.string.err_rate_limited) else r.message
        is ApiResult.Offline -> str(R.string.err_offline)
        is ApiResult.Ok -> ""
    }

    fun submitReport(category: String, note: String, includeScreenshot: Boolean = true) {
        val d = reportDraft ?: return
        if (reportBusy || reportScreenshotProcessing) return
        if (!includeScreenshot) {
            removeReportScreenshot()
        }
        val activeDraft = reportDraft ?: return
        val screenshot = if (includeScreenshot) reportScreenshot else null
        val payload = screenshot?.let { ScreenshotPayload(it.bytes, it.mimeType) }

        reportBusy = true
        reportError = null
        reportEvidenceUploadFailed = false
        viewModelScope.launch {
            when (
                val res = repo.submitReportWithOptionalScreenshot(
                    indicator = activeDraft.indicator,
                    category = category,
                    note = note,
                    existingIncidentId = incidentInfo?.first,
                    alreadyUploadedIncidentId = if (includeScreenshot) activeDraft.uploadedIncidentId else null,
                    alreadyCreatedNewIncident = if (includeScreenshot) activeDraft.createdNewIncident else false,
                    screenshot = payload,
                    reportIdempotencyKey = activeDraft.idempotencyKey,
                    incidentIdempotencyKey = activeDraft.incidentIdempotencyKey,
                    evidenceIdempotencyKey = activeDraft.evidenceIdempotencyKey,
                )
            ) {
                is ReportSubmissionResult.Success -> {
                    reportResult = when {
                        res.response.duplicate && screenshot != null ->
                            "${str(R.string.report_duplicate)}\n\n${str(R.string.report_duplicate_no_evidence)}"
                        res.response.duplicate -> str(R.string.report_duplicate)
                        res.screenshotAttached -> str(R.string.report_done_with_evidence)
                        else -> str(R.string.report_done)
                    }
                }
                is ReportSubmissionResult.EvidenceFailed -> {
                    reportEvidenceUploadFailed = true
                    reportError = formatReportError(res.error)
                }
                is ReportSubmissionResult.ReportFailedAfterEvidence -> {
                    reportDraft = activeDraft.copy(
                        uploadedIncidentId = res.uploadedIncidentId,
                        createdNewIncident = res.createdNewIncident,
                    )
                    reportError = formatReportError(res.error)
                }
                is ReportSubmissionResult.ReportFailed -> {
                    reportError = formatReportError(res.error)
                }
            }
            reportBusy = false
            refreshStatus()
        }
    }

    // --- account / network ---
    var paired by mutableStateOf(Graph.credentials.load() != null)
        private set
    var accountBusy by mutableStateOf(false)
        private set
    var accountError by mutableStateOf<String?>(null)
        private set
    var pairCode by mutableStateOf("")

    private fun deviceLabel() = "${Build.MANUFACTURER} ${Build.MODEL}".trim().take(60)

    fun createAccount() = accountCall { repo.createAccount(deviceLabel()) }

    fun pair() {
        val code = pairCode.trim()
        if (code.length < 8) { accountError = str(R.string.pair_code_hint); return }
        accountCall { repo.pair(code, deviceLabel()) }
    }

    private fun accountCall(block: suspend () -> ApiResult<*>) {
        if (accountBusy) return
        accountBusy = true
        accountError = null
        viewModelScope.launch {
            when (val r = block()) {
                is ApiResult.Ok -> { pairCode = ""; loadAlerts(); FeedSync.syncNow() }
                is ApiResult.Err -> accountError = r.message
                is ApiResult.Offline -> accountError = str(R.string.err_offline)
            }
            accountBusy = false
            refreshStatus()
        }
    }

    fun unpair() {
        viewModelScope.launch {
            runCatching { repo.unpair() }
            alerts = emptyList()
            refreshStatus()
        }
    }

    var alerts by mutableStateOf<List<Alert>>(emptyList())
        private set
    var alertsError by mutableStateOf<String?>(null)
        private set

    fun loadAlerts() {
        if (!repo.isPaired) return
        viewModelScope.launch {
            when (val r = repo.alerts()) {
                is ApiResult.Ok -> { alerts = r.value.alerts; alertsError = null }
                is ApiResult.Err -> alertsError = if (r.httpStatus == 401) str(R.string.err_unauthorized) else r.message
                is ApiResult.Offline -> alertsError = str(R.string.err_offline)
            }
            refreshStatus()
        }
    }

    fun setCallWarnings(on: Boolean) {
        Graph.prefs.callWarnings = on
        refreshStatus()
    }

    var serverSaved by mutableStateOf(false)
        private set

    /** Result of the last GET /health against the configured server. */
    sealed interface Connection {
        data object Idle : Connection
        data object Testing : Connection
        data class Ok(val engine: String) : Connection
        data class Failed(val message: String) : Connection
    }
    var connection by mutableStateOf<Connection>(Connection.Idle)
        private set

    fun testConnection() {
        if (connection == Connection.Testing) return
        connection = Connection.Testing
        viewModelScope.launch {
            connection = when (val r = repo.health()) {
                is ApiResult.Ok -> if (r.value.ok) Connection.Ok(r.value.engine ?: "?") else Connection.Failed(str(R.string.conn_error, "ok=false"))
                is ApiResult.Err -> Connection.Failed(str(R.string.conn_error, "${r.httpStatus} ${r.code}"))
                is ApiResult.Offline -> Connection.Failed(str(R.string.conn_fail))
            }
        }
    }

    fun saveBaseUrls(api: String, web: String) {
        Graph.prefs.apiBaseOverride = api.trim().trimEnd('/').ifBlank { null }
        Graph.prefs.webBaseOverride = web.trim().trimEnd('/').ifBlank { null }
        serverSaved = true
        refreshStatus()
        testConnection()
        syncNow()
        loadAlerts()
    }

    // --- incidents / recovery ---
    /** (incident_id, recovery URL) of the incident created from the current message. */
    var incidentInfo by mutableStateOf<Pair<String, String>?>(null)
        private set
    var incidentBusy by mutableStateOf(false)
        private set
    var incidentError by mutableStateOf<String?>(null)
        private set

    fun createIncident() {
        val text = messageText.trim()
        if (text.isEmpty() || incidentBusy) return
        if (!repo.isPaired) { incidentError = str(R.string.need_account); return }
        incidentBusy = true
        incidentError = null
        viewModelScope.launch {
            when (val r = repo.createIncidentFromMessage(str(R.string.incident_default_title), text, checkOutcome?.assessment)) {
                is ApiResult.Ok -> incidentInfo = r.value.incidentId to WapasRepository.recoveryUrl(Graph.prefs.webBase, r.value.incidentId)
                is ApiResult.Err -> incidentError = if (r.httpStatus == 401) str(R.string.err_unauthorized) else r.message
                is ApiResult.Offline -> incidentError = str(R.string.err_offline)
            }
            incidentBusy = false
            refreshStatus()
        }
    }

    fun recoveryUrl(): String = incidentInfo?.second ?: (Graph.prefs.webBase.trimEnd('/') + "/#recover")

    fun isHindi(): Boolean {
        val loc = getApplication<Application>().resources.configuration.locales[0]
        return loc.language == "hi"
    }
}
