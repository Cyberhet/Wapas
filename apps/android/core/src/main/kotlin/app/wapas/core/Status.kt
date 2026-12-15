package app.wapas.core

/** Network reputation statuses (contract `status`) and risk levels (contract `risk.level`). */
object Status {
    const val UNKNOWN = "unknown"
    const val NO_KNOWN_REPORTS = "no_known_reports"
    const val UNVERIFIED_REPORT = "unverified_report"
    const val SUSPICIOUS = "suspicious"
    const val HIGH_RISK = "high_risk"
    const val VERIFIED_MALICIOUS = "verified_malicious"

    val ALL = listOf(UNKNOWN, NO_KNOWN_REPORTS, UNVERIFIED_REPORT, SUSPICIOUS, HIGH_RISK, VERIFIED_MALICIOUS)

    /** Ordinal severity; unknown values from a newer server are treated as unknown. */
    fun severity(status: String?): Int = ALL.indexOf(status).coerceAtLeast(0)

    /** Statuses the feed distributes and that warrant a call/scan warning. */
    fun isWarning(status: String?): Boolean =
        status == SUSPICIOUS || status == HIGH_RISK || status == VERIFIED_MALICIOUS

    /** Statuses that force a message assessment to level `high`. */
    fun forcesHigh(status: String?): Boolean = status == HIGH_RISK || status == VERIFIED_MALICIOUS

    fun worst(statuses: Iterable<String?>): String =
        statuses.filterNotNull().maxByOrNull { severity(it) } ?: UNKNOWN
}

object RiskLevel {
    const val NONE_FOUND = "none_found"
    const val LOW = "low"
    const val MEDIUM = "medium"
    const val HIGH = "high"
    val ALL = listOf(NONE_FOUND, LOW, MEDIUM, HIGH)

    /** score is the capped sum of weights: 0 → none_found, 1–29 low, 30–59 medium, ≥60 high. */
    fun fromScore(score: Int): String = when {
        score <= 0 -> NONE_FOUND
        score < 30 -> LOW
        score < 60 -> MEDIUM
        else -> HIGH
    }
}
