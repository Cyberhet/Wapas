package app.wapas.core

import java.net.IDN

/**
 * Client mirror of the contract's normalisation rules (NETWORK_API.md "Normalisation").
 * The server is authoritative; this exists so the offline feed can be matched without network.
 * Every function returns null for an invalid indicator.
 */
object Normalize {
    private val UPI_RE = Regex("^[a-z0-9.\\-_]{2,256}@[a-z][a-z0-9.\\-]{1,64}$")

    /** strip spaces/dashes/parens; 0XXXXXXXXXX or 10-digit Indian mobile → +91…; keep other + E.164; 8–15 digits. */
    fun phone(raw: String?): String? {
        if (raw == null) return null
        val s = raw.trim().replace(Regex("[\\s\\-()]"), "")
        if (s.isEmpty()) return null
        if (s.startsWith("+")) {
            val digits = s.substring(1)
            if (!digits.all { it.isDigit() } || digits.length !in 8..15) return null
            return "+$digits"
        }
        if (!s.all { it.isDigit() }) return null
        if (s.length == 11 && s.startsWith("0")) return "+91" + s.substring(1)
        if (s.length == 10 && s[0] in '6'..'9') return "+91$s"
        return null
    }

    /** lowercase scheme+host, IDNA→punycode, drop fragment+query+default port, strip trailing '/'. http/https only. */
    fun url(raw: String?): String? {
        val text = raw?.trim() ?: return null
        if (text.isEmpty()) return null
        val schemeEnd = text.indexOf("://")
        if (schemeEnd <= 0) return null
        val scheme = text.substring(0, schemeEnd).lowercase()
        if (scheme != "http" && scheme != "https") return null
        var rest = text.substring(schemeEnd + 3)
        rest = rest.substringBefore('#').substringBefore('?')
        val slash = rest.indexOf('/')
        var authority = if (slash >= 0) rest.substring(0, slash) else rest
        var path = if (slash >= 0) rest.substring(slash) else ""
        authority = authority.substringAfterLast('@')
        var port = ""
        val colon = authority.lastIndexOf(':')
        var host = authority
        if (colon >= 0 && !authority.endsWith("]")) {
            host = authority.substring(0, colon)
            port = authority.substring(colon + 1)
            if (port.isNotEmpty() && !port.all { it.isDigit() }) return null
        }
        host = asciiHost(host) ?: return null
        if ((scheme == "http" && port == "80") || (scheme == "https" && port == "443")) port = ""
        path = path.trimEnd('/')
        return buildString {
            append(scheme).append("://").append(host)
            if (port.isNotEmpty()) append(':').append(port)
            append(path)
        }
    }

    /** host of the URL (or a bare host), lowercased, punycode, leading www. removed. */
    fun domain(raw: String?): String? {
        val text = raw?.trim() ?: return null
        if (text.isEmpty()) return null
        val asUrl = if (text.contains("://")) text else "http://$text"
        val normal = url(asUrl) ?: return null
        val host = normal.substringAfter("://").substringBefore('/').substringBefore(':')
        return host.removePrefix("www.").ifEmpty { null }
    }

    fun upi(raw: String?): String? {
        val s = raw?.trim()?.lowercase() ?: return null
        return if (UPI_RE.matches(s)) s else null
    }

    fun indicator(type: String, value: String): String? = when (type) {
        IndicatorType.PHONE -> phone(value)
        IndicatorType.URL -> url(value)
        IndicatorType.DOMAIN -> domain(value)
        IndicatorType.UPI -> upi(value)
        else -> value.trim().lowercase().ifEmpty { null }
    }

    private fun asciiHost(host: String): String? {
        val h = host.trim().trimEnd('.')
        if (h.isEmpty()) return null
        return try {
            val ascii = IDN.toASCII(h, IDN.ALLOW_UNASSIGNED).lowercase()
            if (ascii.isEmpty() || ascii.any { it.isWhitespace() }) null else ascii
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    /** Guess the indicator type for a free-text lookup box. */
    fun guessType(input: String): String? {
        val s = input.trim()
        return when {
            s.isEmpty() -> null
            s.startsWith("upi://", ignoreCase = true) -> IndicatorType.UPI
            s.contains("://") -> IndicatorType.URL
            upi(s) != null -> IndicatorType.UPI
            phone(s) != null -> IndicatorType.PHONE
            s.contains('.') && !s.contains(' ') -> IndicatorType.DOMAIN
            else -> null
        }
    }
}
