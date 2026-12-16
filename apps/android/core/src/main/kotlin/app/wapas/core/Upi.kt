package app.wapas.core

import java.net.URLDecoder

/** A parsed `upi://pay?pa=…&pn=…&am=…` payment link (as printed in UPI QR codes). */
data class UpiPayment(
    val payeeAddress: String,
    val payeeName: String?,
    val amount: String?,
    val note: String?,
    val raw: String,
)

object UpiUri {
    /** Parses a upi:// URI. Returns null when it is not a upi URI or has no valid `pa`. */
    fun parse(input: String): UpiPayment? {
        val s = input.trim()
        if (!s.startsWith("upi://", ignoreCase = true)) return null
        val query = s.substringAfter('?', "")
        if (query.isEmpty()) return null
        val params = HashMap<String, String>()
        for (pair in query.split('&')) {
            val k = pair.substringBefore('=').trim().lowercase()
            val v = pair.substringAfter('=', "")
            val decoded = runCatching { URLDecoder.decode(v, "UTF-8") }.getOrDefault(v)
            if (k.isNotEmpty() && k !in params) params[k] = decoded
        }
        val pa = Normalize.upi(params["pa"]) ?: return null
        return UpiPayment(pa, params["pn"]?.ifBlank { null }, params["am"]?.ifBlank { null }, params["tn"]?.ifBlank { null }, s)
    }

    /** A UPI ID typed directly, or the `pa` of a pasted upi:// link. */
    fun idFrom(input: String): String? = parse(input)?.payeeAddress ?: Normalize.upi(input)
}
