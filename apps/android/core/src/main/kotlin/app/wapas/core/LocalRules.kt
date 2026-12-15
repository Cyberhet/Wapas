package app.wapas.core

/**
 * Offline fallback: a Kotlin port of the deterministic red-flag rules in
 * wapas/engine/src/scam_check.ts, combined with a match against the locally cached network feed.
 * Output uses the contract's `Assessment` shape so the UI renders online and offline results the
 * same way; [Assessment.engineVersion] is [ENGINE_VERSION] so the UI can label it "offline".
 * Nothing is sent or stored. OTP-like digit runs are redacted in excerpts.
 */
object LocalRules {
    const val ENGINE_VERSION = "android-offline-1"
    const val MAX_TEXT = 5000

    private data class Rule(
        val id: String,
        val kind: String?,
        val weight: Int,
        val critical: Boolean = false,
        val theme: Boolean = false,
        val re: List<Regex>,
        val guard: ((String, Int, Int) -> Boolean)? = null,
    )

    private val I = setOf(RegexOption.IGNORE_CASE)
    private fun ri(p: String) = Regex(p, I)
    private fun rc(p: String) = Regex(p)

    private fun around(text: String, start: Int, end: Int, before: Int, after: Int) =
        text.substring(maxOf(0, start - before), minOf(text.length, end + after)).lowercase()

    private val NEG_BEFORE = listOf(
        ri("""(?:do not|don'?t|dont|never|not to|kabhi(?: bhi)?)\s+(?:ever\s+)?$"""),
        ri("""\b(?:no (?:bank|one|official|employee|company|agent)|never asks?|will never|won'?t ever|does not ask|doesn'?t ask)\b[^.!?\n]{0,45}$"""),
        ri("""\b(?:fraudsters?|scammers?|criminals|cheats)\b[^.!?\n]{0,60}$"""),
    )
    private val NEG_INSIDE = ri("""\b(?:not|never|mat|na|nahi|nahin|kabhi)\b(?!\s+to\b)|(?:^|\s)(?:न|मत|नहीं)(?=\s|$)""")

    private val notNegated: (String, Int, Int) -> Boolean = { text, start, end ->
        val before = text.substring(maxOf(0, start - 72), start)
        NEG_BEFORE.none { it.containsMatchIn(before) } && !NEG_INSIDE.containsMatchIn(text.substring(start, end))
    }
    private val WARNED = ri("""\b(?:beware|fake|fraudulent|bogus|never trust|don'?t trust|do not trust)\b|सावधान|फर्जी""")
    private val notWarnedAgainst: (String, Int, Int) -> Boolean = { text, start, _ ->
        !WARNED.containsMatchIn(text.substring(maxOf(0, start - 50), start))
    }
    private val SECRET_NEAR = rc("""\b(otp|pin|cvv|password)\b|ओटीपी|पिन""")
    private val notNearSecret: (String, Int, Int) -> Boolean = { t, s, e -> !SECRET_NEAR.containsMatchIn(around(t, s, e, 40, 40)) }

    private const val SECRET = """(?:otp|one[- ]time password|upi pin|m-?pin|atm pin|pin(?! ?code)|cvv|password|passcode|(?:verification|whatsapp|security|secret|login|\d[- ]digit) code)"""
    private const val SAY = """(?:batao|bata do|bata dijiye|bataiye|bataye|batayein|bhejo|bhej do|bhejiye|bhejein|de do|dijiye|share karo|share kar do|share kijiye|share karein|forward karo|forward kar do|bolo|boliye|padh ke sunao)"""

    private val RULES: List<Rule> = listOf(
        Rule("ask_secret", "otp", 70, critical = true, guard = notNegated, re = listOf(
            ri("""\b(?:share|send|tell|give|forward|read out|provide|whatsapp)\b[^.!?\n]{0,30}?\b$SECRET\b"""),
            ri("""\b$SECRET\b[^.!?\n]{0,30}?\b$SAY\b"""),
            ri("""\b(?:send|forward|tell|share)\b (?:me |us )?(?:back )?(?:the|that|this) (?:\d[- ]digit )?code\b"""),
            rc("""(?:ओटीपी|OTP|पिन|PIN|पासवर्ड)[^।.!?\n]{0,30}?(?:बताएं|बताइए|बताओ|बता दो|बता दीजिए|भेजें|भेजो|भेज दो|शेयर करें|दे दो|दीजिए)"""),
        )),
        Rule("pin_to_receive", "collect", 70, critical = true, re = listOf(
            ri("""\b(?:enter|put|type|daalo|dalo|daaliye|daal do|dale)\b[^.!?\n]{0,25}?\b(?:upi )?pin\b[^.!?\n]{0,45}?\b(?:receive|get|credit|credited|milenge|milega|aayenge|aa jayenge|refund|cashback|prize|reward)"""),
            ri("""\b(?:receive|get|claim)\b[^.!?\n]{0,35}?\b(?:money|amount|payment|refund|cashback|prize|reward)\b[^.!?\n]{0,35}?\b(?:enter|put|type)\b[^.!?\n]{0,15}?\bpin\b"""),
            ri("""\bpin\b[^.!?\n]{0,10}?\b(?:daalo|dalo|daaliye|daal do|dale|enter karo|enter karein|enter kare)\b[^.!?\n]{0,45}?\b(?:receive|credit|milenge|milega|aayenge|aa jayenge|aa jaenge)"""),
            ri("""\b(?:paise|paisa|money|amount|payment)\b[^.!?\n]{0,15}?\b(?:lene|pane|receive karne)\b[^.!?\n]{0,10}?\bke liye\b[^.!?\n]{0,15}?\bpin\b"""),
            rc("""(?:पिन|PIN)[^।\n]{0,30}?(?:डालें|डालो|डाल दो)[^।\n]{0,30}?(?:मिलेंगे|मिलेगा|आ जाएंगे)"""),
        )),
        Rule("collect_request", "collect", 40, re = listOf(
            ri("""\b(?:approve|accept|pay)\b[^.!?\n]{0,30}?\b(?:collect )?(?:request|req)\b"""),
            ri("""\brequest\b[^.!?\n]{0,20}?\b(?:approve|accept) (?:karo|kar do|kijiye|karein)\b"""),
        )),
        Rule("mistake_return", "collect", 30, re = listOf(
            ri("""\b(?:by mistake|wrongly (?:sent|transferred|credited)|galti se|accidentally (?:sent|transferred))\b"""),
            rc("""गलती से"""),
        )),
        Rule("remote_app", "remote", 65, critical = true, guard = notNegated, re = listOf(
            ri("""\b(?:any ?desk|team ?viewer|quick ?support|rust ?desk|airdroid|screen ?shar(?:e|ing)|share (?:your|apni|apna) screen)\b"""),
        )),
        Rule("install_app", "remote", 30, re = listOf(
            ri("""\b(?:install|download)\b[^.!?\n]{0,30}?\b(?:app|apk|application|file)\b"""),
            ri("""\b[\w-]+\.apk\b"""),
        )),
        Rule("police_threat", "police", 65, critical = true, theme = true, re = listOf(
            ri("""\bdigital(?:ly)? (?:arrest|custody)\b"""),
            ri("""\b(?:arrest warrant|money laundering|drugs? (?:in|found in|inside) (?:your|the|a) (?:parcel|package|courier)|illegal (?:parcel|items|passports?)|under investigation)\b"""),
            ri("""\b(?:cbi|ncb|narcotics|customs (?:officer|department)|cyber ?(?:crime )?police|crime branch|enforcement directorate|trai|(?:mumbai|delhi) police)\b[^.!?\n]{0,80}?\b(?:arrest|warrant|case|fir|illegal|drugs|laundering|disconnect|blocked|video call|stay on (?:the )?call)"""),
            rc("""डिजिटल अरेस्ट|गिरफ्तार|गिरफ़्तार|वारंट|मनी लॉन्ड्रिंग"""),
        )),
        Rule("recovery_offer", "recovery", 50, guard = notWarnedAgainst, re = listOf(
            ri("""\b(?:recover|get back|return|refund|wapas (?:dila|kara|la))\w*\b[^.!?\n]{0,40}?\b(?:lost|stolen|fraud|scam|scammed|cheated|frozen|blocked|hold)\b[^.!?\n]{0,25}?\b(?:money|amount|funds|paise|paisa|rakam)\b"""),
            ri("""\b(?:money|amount|funds|paise|paisa|rakam)\b[^.!?\n]{0,30}?\b(?:wapas|vapas)\b[^.!?\n]{0,25}?\b(?:dila|kara|mil|la)\w*"""),
            ri("""\b(?:lost|stolen|fraud|scammed|cheated|frozen|blocked|held)\b[^.!?\n]{0,15}?\b(?:money|amount|funds)\b[^.!?\n]{0,40}?\b(?:returned|refunded|recovered|released|credited back)\b"""),
            ri("""\b(?:recovery|refund|claim) (?:agents?|officers?|team|department|cell|specialists?|experts?)\b"""),
            rc("""(?:पैसे|रकम|राशि)[^।\n]{0,25}?(?:वापस)[^।\n]{0,25}?(?:दिला|करा|मिल)"""),
        )),
        Rule("account_threat", "kyc", 45, theme = true,
            guard = { t, s, e -> !Regex("""as (?:per )?(?:your )?request|as requested|at your request""").containsMatchIn(around(t, s, e, 40, 40)) },
            re = listOf(
                ri("""\b(?:kyc|pan|aadhaa?r|re-?kyc)\b[^.!?\n]{0,40}?\b(?:expire[ds]?|expiring|pending|suspend(?:ed)?|block(?:ed)?|deactivat(?:e|ed)|band|not (?:updated|linked|verified)|update (?:now|immediately|your|kare|karein|karo|kijiye|karne|karna|today)|will be)\b"""),
                ri("""\b(?:your|aapka|aapke|ur)\b[^.!?\n]{0,25}?\b(?:account|a/c|card|wallet|sim|number|khata)\b[^.!?\n]{0,30}?\b(?:will be|has been|is being|is|ho jayega|ho jaega|hoga|kar diya jayega)\b[^.!?\n]{0,15}?\b(?:block(?:ed)?|suspend(?:ed)?|deactivat(?:ed)?|frozen|freeze|band|closed|disconnect(?:ed)?|terminated)\b"""),
                ri("""\b(?:aapka|aapke|apka|apke|tumhara)\b[^.!?\n]{0,25}?\b(?:account|khata|card|sim|number|wallet)\b[^.!?\n]{0,20}?\b(?:band|block|suspend|freeze)\b[^.!?\n]{0,10}?\b(?:ho jayega|ho jaega|kar diya jayega|kar diya jaega|hoga)\b"""),
                rc("""(?:केवाईसी|KYC|खाता|अकाउंट|सिम)[^।.!?\n]{0,40}?(?:बंद|ब्लॉक|निलंबित)"""),
            )),
        Rule("bill_threat", "bill", 50, theme = true,
            guard = { t, s, e -> !Regex("""maintenance|scheduled|outage|shutdown|planned""").containsMatchIn(around(t, s, e, 60, 60)) },
            re = listOf(
                ri("""\b(?:electricity|bijli|light|power|gas)\b[^.!?\n]{0,60}?\b(?:disconnect(?:ed|ion)?|cut|kat|kaat|band)\b"""),
                rc("""बिजली[^।\n]{0,40}?(?:काट|कट|बंद)"""),
            )),
        Rule("prize", "prize", 50, theme = true, re = listOf(
            ri("""\b(?:you have won|you've won|you won(?!['’])|winner of|lottery|kbc|lucky draw|jackpot|prize money|inaam)\b"""),
            ri("""\bcongratulations\b[^.!?\n]{0,40}?\b(?:won|winner|selected|prize|lottery|gift)\b"""),
            ri("""\b(?:free money|free cash|easy money|money for free|free ka paisa|paisa free|free paisa)\b"""),
            rc("""इनाम|लॉटरी|मुफ़्त पैसे|मुफ्त पैसे|मुफ़्त पैसा|मुफ्त पैसा"""),
        )),
        Rule("refund_bait", "refund", 30, re = listOf(
            ri("""\b(?:refund|cashback|reward points?|bonus|income tax refund)\b[^\n]{0,60}?\b(?:click|claim|redeem|link)\b"""),
        )),
        Rule("fee_first", "fee", 45, re = listOf(
            ri("""\b(?:pay|deposit|transfer|send|jama karo|jama kare|bhejo)\b[^.!?\n]{0,40}?\b(?:fee|fees|charge|charges|deposit|tax|gst|amount)\b[^.!?\n]{0,40}?\b(?:to|for|before|tabhi)\b[^.!?\n]{0,20}?\b(?:get|receive|release|claim|unlock|activate|process|withdraw|milega|milenge)\b"""),
            ri("""\b(?:registration|processing|release|clearance|verification|security|file|insurance|courier) (?:fee|fees|charge|charges|amount|deposit)\b"""),
            ri("""\b(?:verification|fee|charge|charges|processing|file|registration|release|clearance)\b[^.!?\n]{0,30}?\d[\d,]*\s*(?:rupaye|rupees|rupiya|rs)?\s*(?:bhejo|bhej do|bhejiye|jama karo|jama kare|pay karo|transfer karo)\b"""),
            rc("""(?:फीस|शुल्क)[^।\n]{0,25}?(?:जमा|भरें|भेजें)"""),
        )),
        Rule("instant_loan", "fee", 20, re = listOf(
            ri("""\bloan\b[^.!?\n]{0,40}?\b(?:approved|sanctioned|pre-approved)\b[^.!?\n]{0,20}?\b(?:instantly|instant|today|now)\b"""),
        )),
        Rule("job_offer", "job", 55, theme = true, re = listOf(
            ri("""\b(?:part[- ]time (?:job|work)|work from home|ghar baithe|online job|daily (?:income|earning)|like (?:youtube )?videos|rate (?:hotels|products|movies)|prepaid task|telegram task|task based)\b"""),
            ri("""\bearn\b[^.!?\n]{0,30}?\b(?:daily|per day|a day|every day|weekly|per week|from home)\b"""),
        )),
        Rule("investment", "invest", 55, theme = true, re = listOf(
            ri("""\b(?:guaranteed (?:returns?|profit|income)|double your money|paisa double|\d+ ?% (?:daily|weekly|monthly|per day) (?:returns?|profit)|stock (?:tips|market) (?:group|class|vip)|ipo allotment|crypto (?:trading|profit|investment))\b"""),
        )),
        Rule("new_number", "family", 45, re = listOf(
            ri("""\b(?:this is my new number|my new number|(?:my|mera) (?:old )?(?:phone|mobile) (?:is )?(?:broke|broken|lost|not working|kharab)|mera naya number|naya number hai)\b"""),
        )),
        Rule("mobile_helpline", null, 25, re = listOf(
            ri("""\b(?:call|contact|whatsapp|customer care|helpline|support|officer|executive)\b[^0-9\n]{0,25}?(?:\+?91[\s-]?)?[6-9]\d{4}\s?\d{5}\b"""),
        )),
        Rule("chat_handle", null, 15, re = listOf(
            ri("""\b(?:telegram|whatsapp)\b[^.!?\n]{0,20}?@\w{3,}"""),
            ri("""\b(?:join|contact)\b[^.!?\n]{0,20}?\btelegram\b"""),
        )),
        Rule("secrecy", null, 20, guard = notNearSecret, re = listOf(
            ri("""\b(?:don'?t|do not|dont) (?:tell|inform) (?:anyone|anybody|your family|family|the bank|police)\b"""),
            ri("""\bkeep (?:this|it) (?:secret|confidential)\b"""),
            ri("""\bkisi ko (?:mat|na) bata\w*"""),
        )),
        Rule("urgency", null, 15, re = listOf(
            ri("""\b(?:within (?:24|48|2|12|1) ?(?:hours?|hrs?)|immediately|urgent(?:ly)?|today itself|last (?:chance|warning|reminder)|tonight|turant|abhi ke abhi|jaldi karo|warna|otherwise your)\b"""),
            rc("""तुरंत|आज ही|वरना"""),
        )),
    )

    private val OFFICIAL = listOf(
        "gov.in", "nic.in", "bank.in", "sbi", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com", "axisbank.com",
        "kotak.com", "pnbindia.in", "bankofbaroda.in", "canarabank.com", "unionbankofindia.co.in", "idfcfirstbank.com",
        "yesbank.in", "indusind.com", "paytm.com", "phonepe.com", "pay.google.com", "npci.org.in", "bhimupi.org.in",
        "rbi.org.in", "irctc.co.in", "amazon.in", "amazon.com", "flipkart.com", "airtel.in", "jio.com", "bescom.co.in",
        "mahadiscom.in", "tatapower.com", "bsesdelhi.com", "indiapost.gov.in",
    )
    private val BRANDS = rc("""(?:sbi|hdfc|icici|axis|kotak|pnb|bankofbaroda|canara|paytm|phonepe|gpay|googlepay|npci|bhim|uidai|aadhaa?r|incometax|epfo|rbi|irctc|amazon|flipkart|airtel|jio|bescom|mahadiscom|msedcl|tneb|bses|tatapower|indiapost|india-post|cybercrime|customs)""")
    private val SHORTENERS = setOf("bit.ly", "tinyurl.com", "goo.gl", "t.ly", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "tiny.cc",
        "ow.ly", "s.id", "v.gd", "rebrand.ly", "t.co", "shorte.st", "bitly.com")
    private val RISKY_TLD = rc("""\.(?:xyz|top|club|online|site|icu|buzz|live|vip|shop|tk|ml|ga|cf|gq|click|link|rest|cam|work|support|info|cyou|sbs|lol)$""")
    private val URL_RE = ri("""(?<![@\w.-])(?:https?://[^\s<>"'()]+|www\.[^\s<>"'()]+|(?:[a-z0-9-]+\.)+(?:com|in|net|org|xyz|top|club|online|site|info|icu|buzz|live|link|vip|shop|co|me|app|io|ly|gl|gd|cc|tk|ml|ga|cf|gq|click|sbi|cyou|sbs|lol|example)(?:/[^\s<>"'()]*)?)""")
    private val LINK_WEIGHT = mapOf("lookalike" to 50, "ip" to 40, "punycode" to 40, "apk" to 60, "shortener" to 25, "risky_tld" to 25, "plain_http" to 10)
    private val AWARENESS = ri("""\b(?:beware|be aware|be careful|fraudsters?|scammers?|never asks?|will never|do not fall|don'?t fall|stay safe|stay alert|fraud alert|safety tip)\b|सावधान|सतर्क|धोखाधड़ी से बचें|कभी नहीं मांगता""")

    private val PHONE_RE = Regex("""(?<![\d+])(?:\+\d{1,3}[\s-]?)?(?:0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)""")
    private val UPI_RE = Regex("""(?<![\w.\-@])[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}(?![\w@])""")
    private val OTP_DIGITS = Regex("""(?<!\d)\d{4,8}(?!\d)""")

    data class Link(val url: String, val host: String, val issues: List<String>)

    fun linkIssues(raw: String): Link {
        val url = raw.replace(Regex("[.,;:!?)]+$"), "")
        val withScheme = if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(url)) url else "http://$url"
        val afterScheme = withScheme.substringAfter("://")
        val authority = afterScheme.substringBefore('/').substringBefore('?').substringBefore('#')
        val host = authority.substringAfterLast('@').substringBefore(':').lowercase()
        val path = ("/" + afterScheme.substringAfter('/', "")).substringBefore('?').substringBefore('#').lowercase()
        val issues = mutableListOf<String>()
        val official = OFFICIAL.any { host == it || host.endsWith(".$it") }
        if (Regex("""^\d{1,3}(?:\.\d{1,3}){3}$""").matches(host)) issues += "ip"
        if (host.split('.').any { it.startsWith("xn--") }) issues += "punycode"
        if (host in SHORTENERS) issues += "shortener"
        if (!official && RISKY_TLD.containsMatchIn(host)) issues += "risky_tld"
        if (!official && BRANDS.containsMatchIn(host.replace('.', '-'))) issues += "lookalike"
        if (path.endsWith(".apk")) issues += "apk"
        if (!official && Regex("^http://", RegexOption.IGNORE_CASE).containsMatchIn(url) && issues.isEmpty()) issues += "plain_http"
        return Link(url, host, issues)
    }

    private data class Hit(val rule: String, val weight: Int, val start: Int, val end: Int, val text: String)

    /** Redact OTP-like digit runs (4–8 digits not part of a longer number). */
    fun redactOtp(s: String): String = OTP_DIGITS.replace(s) { "*".repeat(6) }

    /** Indicators found in free text (normalised), for feed matching and reporting. */
    fun extractIndicators(text: String): List<Indicator> {
        val out = LinkedHashSet<Indicator>()
        for (m in URL_RE.findAll(text)) {
            val link = linkIssues(m.value)
            val withScheme = if (link.url.contains("://")) link.url else "http://${link.url}"
            Normalize.url(withScheme)?.let { out += Indicator(IndicatorType.URL, it) }
            Normalize.domain(withScheme)?.let { out += Indicator(IndicatorType.DOMAIN, it) }
        }
        for (m in UPI_RE.findAll(text)) {
            // An e-mail address is not a UPI ID: skip handles whose provider has a dot-TLD.
            if (m.value.substringAfter('@').contains('.')) continue
            Normalize.upi(m.value)?.let { out += Indicator(IndicatorType.UPI, it) }
        }
        for (m in PHONE_RE.findAll(text)) {
            Normalize.phone(m.value)?.let { out += Indicator(IndicatorType.PHONE, it) }
        }
        return out.toList()
    }

    /**
     * Run the rules and the feed match. [lookup] returns a cached feed status for a normalised
     * indicator, or null when the indicator is not in the local cache.
     */
    fun analyze(input: String, lookup: (Indicator) -> FeedIndicator? = { null }): Assessment {
        val text = input.take(MAX_TEXT)
        val warning = AWARENESS.containsMatchIn(text)
        val found = mutableListOf<Hit>()
        val ruleWeight = LinkedHashMap<String, Int>()
        val kindOf = HashMap<String, String?>()

        for (rule in RULES) {
            if (warning && rule.theme) continue
            for (re in rule.re) {
                for (m in re.findAll(text)) {
                    val start = m.range.first
                    val end = m.range.last + 1
                    if (rule.guard != null && !rule.guard.invoke(text, start, end)) continue
                    found += Hit(rule.id, rule.weight, start, end, m.value)
                    ruleWeight[rule.id] = rule.weight
                    kindOf[rule.id] = rule.kind
                }
            }
        }
        for (m in URL_RE.findAll(text)) {
            val link = linkIssues(m.value)
            for (issue in link.issues) {
                val id = "link_$issue"
                val w = LINK_WEIGHT.getValue(issue)
                found += Hit(id, w, m.range.first, m.range.first + link.url.length, link.url)
                ruleWeight[id] = w
                kindOf[id] = if (issue == "apk") "remote" else "link"
            }
        }

        val ordered = ruleWeight.entries.sortedWith(compareBy<Map.Entry<String, Int>>({ -it.value }, { it.key }))
        val score = minOf(100, ruleWeight.values.sum())
        val signals = ordered.map { (id, w) ->
            val hit = found.filter { it.rule == id }.maxByOrNull { it.weight }
            Signal(
                id = id,
                label = SignalLabels.en(id),
                labelHi = SignalLabels.hi(id),
                weight = w,
                excerpt = hit?.text?.let { redactOtp(it.trim()).take(120) },
            )
        }

        val indicators = extractIndicators(text).map { ind ->
            val hit = lookup(ind)
            AssessedIndicator(ind.type, ind.value, hit?.status ?: Status.UNKNOWN, hit?.reportCount ?: 0)
        }
        var level = RiskLevel.fromScore(score)
        if (indicators.any { Status.forcesHigh(it.status) }) level = RiskLevel.HIGH

        val strongest = ordered.firstOrNull { kindOf[it.key] != null && kindOf[it.key] != "link" }?.key
            ?: ordered.firstOrNull { kindOf[it.key] != null }?.key
        val kind = strongest?.let { kindOf[it] }
        return Assessment(
            engine = "deterministic-rules",
            engineVersion = ENGINE_VERSION,
            risk = Risk(level, score),
            signals = signals,
            indicators = indicators,
            advice = Advice.en(kind, level),
            adviceHi = Advice.hi(kind, level),
            disclaimer = "Rule-based check, run offline on this phone. It can miss scams and can flag genuine messages.",
        )
    }
}

internal object SignalLabels {
    private val EN = mapOf(
        "ask_secret" to "Asks for an OTP, PIN or password",
        "pin_to_receive" to "Asks you to enter a PIN to receive money",
        "collect_request" to "Asks you to approve a payment request",
        "mistake_return" to "\"Sent by mistake\" — return request",
        "remote_app" to "Asks you to install a screen-sharing app",
        "install_app" to "Asks you to install an app or file",
        "police_threat" to "Police / arrest threat",
        "recovery_offer" to "Offers to recover lost money",
        "account_threat" to "Threatens to block your account or KYC",
        "bill_threat" to "Threatens to cut your electricity",
        "prize" to "Prize, lottery or free-money claim",
        "refund_bait" to "Refund or cashback bait",
        "fee_first" to "Asks for a fee before you get money",
        "instant_loan" to "Instant loan offer",
        "job_offer" to "Easy job / task offer",
        "investment" to "Guaranteed returns claim",
        "new_number" to "\"This is my new number\"",
        "mobile_helpline" to "Personal mobile number given as a helpline",
        "chat_handle" to "Moves you to Telegram/WhatsApp",
        "secrecy" to "Tells you to keep it secret",
        "urgency" to "Pressure to act immediately",
        "link_lookalike" to "Link imitates a bank or brand",
        "link_ip" to "Link uses a bare IP address",
        "link_punycode" to "Link uses look-alike characters",
        "link_apk" to "Link downloads an app (.apk)",
        "link_shortener" to "Shortened link hides the destination",
        "link_risky_tld" to "Link uses a domain ending often abused",
        "link_plain_http" to "Link is not encrypted (http)",
    )
    private val HI = mapOf(
        "ask_secret" to "OTP, PIN या पासवर्ड माँगता है",
        "pin_to_receive" to "पैसे पाने के लिए PIN डालने को कहता है",
        "collect_request" to "पेमेंट रिक्वेस्ट मंज़ूर करने को कहता है",
        "mistake_return" to "\"गलती से भेजा\" — पैसे लौटाने की माँग",
        "remote_app" to "स्क्रीन-शेयरिंग ऐप इंस्टॉल करने को कहता है",
        "install_app" to "ऐप या फ़ाइल इंस्टॉल करने को कहता है",
        "police_threat" to "पुलिस / गिरफ़्तारी की धमकी",
        "recovery_offer" to "खोए पैसे वापस दिलाने का दावा",
        "account_threat" to "खाता या KYC बंद करने की धमकी",
        "bill_threat" to "बिजली काटने की धमकी",
        "prize" to "इनाम, लॉटरी या मुफ़्त पैसे का दावा",
        "refund_bait" to "रिफ़ंड या कैशबैक का लालच",
        "fee_first" to "पैसे देने से पहले फ़ीस माँगता है",
        "instant_loan" to "तुरंत लोन का ऑफ़र",
        "job_offer" to "आसान नौकरी / टास्क का ऑफ़र",
        "investment" to "पक्के मुनाफ़े का दावा",
        "new_number" to "\"यह मेरा नया नंबर है\"",
        "mobile_helpline" to "हेल्पलाइन के नाम पर निजी मोबाइल नंबर",
        "chat_handle" to "Telegram/WhatsApp पर बुलाता है",
        "secrecy" to "बात छुपाने को कहता है",
        "urgency" to "तुरंत कुछ करने का दबाव",
        "link_lookalike" to "लिंक किसी बैंक या ब्रांड की नकल करता है",
        "link_ip" to "लिंक में सीधा IP पता है",
        "link_punycode" to "लिंक में मिलते-जुलते अक्षर हैं",
        "link_apk" to "लिंक से ऐप (.apk) डाउनलोड होता है",
        "link_shortener" to "छोटा लिंक असली पता छुपाता है",
        "link_risky_tld" to "लिंक का डोमेन अक्सर धोखे में इस्तेमाल होता है",
        "link_plain_http" to "लिंक सुरक्षित (https) नहीं है",
    )
    fun en(id: String) = EN[id] ?: id
    fun hi(id: String) = HI[id] ?: EN[id] ?: id
}

internal object Advice {
    private const val BASE_EN = "Do not share OTPs, UPI PINs or passwords with anyone."
    private const val BASE_HI = "OTP, UPI PIN या पासवर्ड किसी के साथ साझा न करें।"
    private val KIND_EN = mapOf(
        "otp" to "No bank, police or company asks for an OTP. Do not reply.",
        "collect" to "You never need to enter a UPI PIN to receive money.",
        "remote" to "Do not install apps someone sends you; uninstall any screen-sharing app you installed for them.",
        "police" to "Police never arrest anyone over a video call. Hang up and call 1930 if you are being pressured.",
        "recovery" to "Nobody can recover lost money for a fee. Use cybercrime.gov.in or 1930 only.",
        "kyc" to "Update KYC only through your bank's official app or branch, never through a link in a message.",
        "bill" to "Check your bill on the official electricity board website; do not call numbers from the message.",
        "prize" to "Nobody gives away free money. You cannot win a lottery you did not enter.",
        "refund" to "Refunds arrive without you clicking links or entering a PIN.",
        "fee" to "Genuine payouts never ask for a fee first.",
        "job" to "Jobs that pay for tasks and then ask you to deposit money are scams.",
        "invest" to "Guaranteed high returns are a warning sign. Check SEBI registration.",
        "family" to "Call the person on their old number before sending any money.",
        "link" to "Do not open the link. Type the official website yourself.",
    )
    private val KIND_HI = mapOf(
        "otp" to "कोई बैंक, पुलिस या कंपनी OTP नहीं माँगती। जवाब न दें।",
        "collect" to "पैसे पाने के लिए कभी UPI PIN डालने की ज़रूरत नहीं होती।",
        "remote" to "किसी के भेजे ऐप इंस्टॉल न करें; उनके कहने पर लगाया स्क्रीन-शेयरिंग ऐप हटा दें।",
        "police" to "पुलिस वीडियो कॉल पर गिरफ़्तार नहीं करती। दबाव हो तो कॉल काटें और 1930 पर कॉल करें।",
        "recovery" to "कोई फ़ीस लेकर खोए पैसे वापस नहीं दिला सकता। सिर्फ़ cybercrime.gov.in या 1930 का उपयोग करें।",
        "kyc" to "KYC सिर्फ़ बैंक के आधिकारिक ऐप या शाखा से अपडेट करें, मैसेज के लिंक से नहीं।",
        "bill" to "बिल बिजली बोर्ड की आधिकारिक वेबसाइट पर जाँचें; मैसेज के नंबर पर कॉल न करें।",
        "prize" to "कोई मुफ़्त पैसे नहीं देता। जिस लॉटरी में आपने भाग नहीं लिया, उसे आप नहीं जीत सकते।",
        "refund" to "रिफ़ंड बिना लिंक खोले या PIN डाले आता है।",
        "fee" to "असली भुगतान से पहले कभी फ़ीस नहीं माँगी जाती।",
        "job" to "जो काम के बदले पैसे देकर फिर पैसे जमा करवाए, वह धोखा है।",
        "invest" to "पक्का ऊँचा मुनाफ़ा चेतावनी का संकेत है। SEBI पंजीकरण जाँचें।",
        "family" to "पैसे भेजने से पहले उस व्यक्ति को पुराने नंबर पर कॉल करें।",
        "link" to "लिंक न खोलें। आधिकारिक वेबसाइट खुद टाइप करें।",
    )
    fun en(kind: String?, level: String): List<String> = listOfNotNull(KIND_EN[kind], BASE_EN) +
        if (level == RiskLevel.NONE_FOUND) listOf("No warning signs found does not mean the message is safe.") else emptyList()
    fun hi(kind: String?, level: String): List<String> = listOfNotNull(KIND_HI[kind], BASE_HI) +
        if (level == RiskLevel.NONE_FOUND) listOf("कोई चेतावनी संकेत न मिलने का मतलब यह नहीं कि मैसेज सुरक्षित है।") else emptyList()
}
