package app.wapas.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Wire models for packages/contracts/NETWORK_API.md (v1). Unknown fields are ignored. */
val WapasJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    encodeDefaults = true
    coerceInputValues = true
}

object Platform { const val ANDROID = "android" }

/** GET /health: public liveness check (no account needed). */
@Serializable
data class Health(val ok: Boolean = false, val engine: String? = null, val packs: String? = null)

object IndicatorType {
    const val PHONE = "phone"
    const val URL = "url"
    const val DOMAIN = "domain"
    const val UPI = "upi"
    const val MESSAGE_PATTERN = "message_pattern"
    const val ORGANIZATION = "organization"
    val ALL = listOf(PHONE, URL, DOMAIN, UPI, MESSAGE_PATTERN, ORGANIZATION)
}

object ReportCategory {
    val ALL = listOf(
        "phishing", "payment_fraud", "impersonation", "fake_kyc", "digital_arrest",
        "job_investment", "otp_request", "other", "not_scam",
    )
}

@Serializable
data class Indicator(val type: String, val value: String)

@Serializable
data class DeviceInfo(val platform: String = Platform.ANDROID, val label: String)

@Serializable
data class CreateAccountRequest(val device: DeviceInfo)

@Serializable
data class PairRequest(val code: String, val device: DeviceInfo)

@Serializable
data class DeviceCredentials(
    @SerialName("account_id") val accountId: String,
    @SerialName("device_id") val deviceId: String,
    @SerialName("device_token") val deviceToken: String,
)

@Serializable
data class Privacy(
    @SerialName("share_reports") val shareReports: Boolean = true,
    @SerialName("log_encounters") val logEncounters: Boolean = true,
    @SerialName("evidence_retention_days") val evidenceRetentionDays: Int = 90,
)

@Serializable
data class Me(
    @SerialName("account_id") val accountId: String,
    @SerialName("device_id") val deviceId: String,
    val platform: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    val privacy: Privacy? = null,
)

@Serializable
data class Risk(val level: String, val score: Int)

@Serializable
data class Signal(
    val id: String,
    val label: String,
    @SerialName("label_hi") val labelHi: String? = null,
    val weight: Int = 0,
    val excerpt: String? = null,
)

@Serializable
data class AssessedIndicator(
    val type: String,
    val value: String,
    val status: String = Status.UNKNOWN,
    @SerialName("report_count") val reportCount: Int = 0,
)

@Serializable
data class Assessment(
    val engine: String = "deterministic-rules",
    @SerialName("engine_version") val engineVersion: String = "",
    val risk: Risk,
    val signals: List<Signal> = emptyList(),
    val indicators: List<AssessedIndicator> = emptyList(),
    val advice: List<String> = emptyList(),
    @SerialName("advice_hi") val adviceHi: List<String> = emptyList(),
    val disclaimer: String = "",
)

@Serializable
data class IndicatorStatus(
    val indicator: Indicator,
    val valid: Boolean = false,
    val status: String = Status.UNKNOWN,
    @SerialName("report_count") val reportCount: Int = 0,
    @SerialName("independent_reporters") val independentReporters: Int = 0,
    val platforms: List<String> = emptyList(),
    val categories: List<String> = emptyList(),
    @SerialName("first_reported_at") val firstReportedAt: String? = null,
    @SerialName("last_reported_at") val lastReportedAt: String? = null,
    val explanation: String? = null,
)

@Serializable
data class ReportRequest(
    val indicator: Indicator,
    val category: String,
    @SerialName("source_platform") val sourcePlatform: String = Platform.ANDROID,
    val note: String? = null,
    @SerialName("incident_id") val incidentId: String? = null,
    val related: List<Indicator>? = null,
)

@Serializable
data class ReportResponse(
    @SerialName("report_id") val reportId: String,
    @SerialName("indicator_status") val indicatorStatus: IndicatorStatus? = null,
    val duplicate: Boolean = false,
)

@Serializable
data class FeedIndicator(
    val type: String,
    val value: String,
    val status: String,
    @SerialName("report_count") val reportCount: Int = 0,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class Feed(
    @SerialName("generated_at") val generatedAt: String? = null,
    val cursor: String? = null,
    val indicators: List<FeedIndicator> = emptyList(),
)

@Serializable
data class AlertRequest(
    val kind: String,
    val platform: String = Platform.ANDROID,
    val indicator: Indicator? = null,
    @SerialName("risk_level") val riskLevel: String? = null,
    val title: String,
)

@Serializable
data class Alert(
    @SerialName("alert_id") val alertId: String,
    val kind: String,
    val platform: String? = null,
    @SerialName("device_id") val deviceId: String? = null,
    val indicator: Indicator? = null,
    @SerialName("risk_level") val riskLevel: String? = null,
    val title: String = "",
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class AlertList(val alerts: List<Alert> = emptyList(), @SerialName("next_cursor") val nextCursor: String? = null)

@Serializable
data class IncidentRequest(
    val title: String,
    val description: String? = null,
    @SerialName("source_platform") val sourcePlatform: String = Platform.ANDROID,
    val indicators: List<Indicator>? = null,
    @SerialName("occurred_at") val occurredAt: String? = null,
)

@Serializable
data class Incident(
    @SerialName("incident_id") val incidentId: String,
    val title: String = "",
    val description: String? = null,
    val status: String = "open",
    @SerialName("source_platform") val sourcePlatform: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null,
    @SerialName("recovery_case_id") val recoveryCaseId: String? = null,
    @SerialName("evidence_count") val evidenceCount: Int = 0,
)

@Serializable
data class EvidenceRequest(
    val kind: String,
    val origin: String,
    val content: String? = null,
    @SerialName("content_base64") val contentBase64: String? = null,
    @SerialName("mime_type") val mimeType: String? = null,
    @SerialName("captured_at") val capturedAt: String? = null,
    @SerialName("source_platform") val sourcePlatform: String = Platform.ANDROID,
)

@Serializable
data class Evidence(
    @SerialName("evidence_id") val evidenceId: String,
    val kind: String,
    val origin: String,
    val sha256: String? = null,
    @SerialName("size_bytes") val sizeBytes: Long = 0,
)

@Serializable
data class ApiErrorBody(val error: ApiErrorDetail)

@Serializable
data class ApiErrorDetail(val code: String, val message: String = "")
