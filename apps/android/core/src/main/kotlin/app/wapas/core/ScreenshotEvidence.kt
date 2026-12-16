package app.wapas.core

/**
 * Validation and constants for optional screenshot evidence attached to a community report.
 * Matches `packages/contracts/NETWORK_API.md` and `wapas/backend/network.py` (2 MiB decoded,
 * PNG/JPEG/WebP verified by file signature).
 */
object ScreenshotEvidence {
    const val MAX_BYTES: Int = 2 * 1024 * 1024
    val ALLOWED_MIME_TYPES: Set<String> = setOf("image/png", "image/jpeg", "image/webp")

    private val PNG_MAGIC = byteArrayOf(
        0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
    )
    private val JPEG_MAGIC = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte())
    private val RIFF_MAGIC = byteArrayOf(0x52, 0x49, 0x46, 0x46) // "RIFF"
    private val WEBP_MAGIC = byteArrayOf(0x57, 0x45, 0x42, 0x50) // "WEBP"

    enum class RejectReason { EMPTY, UNSUPPORTED_FORMAT, TOO_LARGE }

    sealed class Validation {
        data class Valid(val mimeType: String, val sizeBytes: Int) : Validation()
        data class Invalid(val reason: RejectReason) : Validation()
    }

    /** Detects PNG, JPEG, or WebP solely from magic bytes; never trusts filename extensions. */
    fun detectMimeType(bytes: ByteArray): String? {
        if (bytes.size >= PNG_MAGIC.size && PNG_MAGIC.indices.all { bytes[it] == PNG_MAGIC[it] }) {
            return "image/png"
        }
        if (bytes.size >= JPEG_MAGIC.size && JPEG_MAGIC.indices.all { bytes[it] == JPEG_MAGIC[it] }) {
            return "image/jpeg"
        }
        if (bytes.size >= 12 &&
            RIFF_MAGIC.indices.all { bytes[it] == RIFF_MAGIC[it] } &&
            WEBP_MAGIC.indices.all { bytes[8 + it] == WEBP_MAGIC[it] }
        ) {
            return "image/webp"
        }
        return null
    }

    fun normalizeMimeType(mime: String?): String? = when (mime?.trim()?.lowercase()) {
        "image/jpg", "image/pjpeg" -> "image/jpeg"
        "image/png" -> "image/png"
        "image/jpeg" -> "image/jpeg"
        "image/webp" -> "image/webp"
        else -> mime?.trim()?.lowercase()?.ifEmpty { null }
    }

    fun validate(bytes: ByteArray, declaredMime: String? = null): Validation {
        if (bytes.isEmpty()) return Validation.Invalid(RejectReason.EMPTY)
        val detected = detectMimeType(bytes) ?: return Validation.Invalid(RejectReason.UNSUPPORTED_FORMAT)
        val declared = normalizeMimeType(declaredMime)
        if (declared != null && (declared !in ALLOWED_MIME_TYPES || declared != detected)) {
            return Validation.Invalid(RejectReason.UNSUPPORTED_FORMAT)
        }
        if (bytes.size > MAX_BYTES) return Validation.Invalid(RejectReason.TOO_LARGE)
        return Validation.Valid(detected, bytes.size)
    }
}

/** Validated screenshot bytes ready for base64 upload through `POST /v1/incidents/{id}/evidence`. */
class ScreenshotPayload(
    val bytes: ByteArray,
    val mimeType: String,
)

/** Outcome of submitting a report with an optional screenshot, preserving partial-success state. */
sealed class ReportSubmissionResult {
    data class Success(
        val response: ReportResponse,
        val screenshotAttached: Boolean,
        val incidentId: String? = null,
    ) : ReportSubmissionResult()

    data class EvidenceFailed(
        val error: ApiResult<*>,
    ) : ReportSubmissionResult()

    data class ReportFailedAfterEvidence(
        val error: ApiResult<*>,
        val uploadedIncidentId: String,
        val createdNewIncident: Boolean,
    ) : ReportSubmissionResult()

    data class ReportFailed(
        val error: ApiResult<*>,
    ) : ReportSubmissionResult()
}
