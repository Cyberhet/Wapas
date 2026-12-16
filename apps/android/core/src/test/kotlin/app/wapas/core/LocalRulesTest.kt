package app.wapas.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalRulesTest {
    private val sms = Contract.demo.getValue("sms")

    @Test fun demoSmsIsHighWithExplainableSignals() {
        val a = LocalRules.analyze(sms)
        assertEquals(RiskLevel.HIGH, a.risk.level)
        assertEquals(100, a.risk.score)
        val ids = a.signals.map { it.id }
        assertTrue(ids.toString(), "ask_secret" in ids)
        assertTrue(ids.toString(), "account_threat" in ids)
        assertTrue(ids.toString(), "link_lookalike" in ids)
        assertTrue(ids.toString(), "mobile_helpline" in ids)
        assertEquals(LocalRules.ENGINE_VERSION, a.engineVersion)
        assertTrue(a.signals.all { !it.labelHi.isNullOrBlank() })
        assertTrue(a.adviceHi.isNotEmpty())
        assertTrue(a.disclaimer.startsWith("Rule-based check"))
    }

    @Test fun freeMoneyBaitIsFlagged() {
        val ids = LocalRules.analyze("GET FREE MONEY").signals.map { it.id }
        assertTrue(ids.toString(), "prize" in ids)
        assertTrue(LocalRules.analyze("Are you free tomorrow?").signals.none { it.id == "prize" })
    }

    @Test fun demoSmsIndicatorsAreNormalised() {
        val inds = LocalRules.extractIndicators(sms)
        assertTrue(inds.toString(), Indicator("url", Contract.demo.getValue("phish_url")) in inds)
        assertTrue(inds.toString(), Indicator("domain", Contract.demo.getValue("phish_domain")) in inds)
        assertTrue(inds.toString(), Indicator("phone", Contract.demo.getValue("phone")) in inds)
    }

    @Test fun upiInTextButNotEmail() {
        val inds = LocalRules.extractIndicators("Pay to kyc.refund.help@okdemo or mail help@bank.example")
        assertTrue(Indicator("upi", "kyc.refund.help@okdemo") in inds)
        assertFalse(inds.any { it.type == "upi" && it.value.startsWith("help@") })
    }

    @Test fun bankWarningIsNotARequest() {
        val a = LocalRules.analyze("SBI never asks for your OTP. Do not share your OTP with anyone. Beware of fraudsters.")
        assertFalse(a.signals.map { it.id }.toString(), a.signals.any { it.id == "ask_secret" })
    }

    @Test fun benignMessageIsNoneFoundButNotSafe() {
        val a = LocalRules.analyze("Lunch at 1 tomorrow? I'll book the table.")
        assertEquals(RiskLevel.NONE_FOUND, a.risk.level)
        assertTrue(a.advice.any { it.contains("does not mean") })
    }

    @Test fun hindiOtpRequest() {
        val a = LocalRules.analyze("आपका खाता बंद हो जाएगा। OTP बताएं तुरंत।")
        assertTrue(a.signals.map { it.id }.toString(), a.signals.any { it.id == "ask_secret" })
        assertEquals(RiskLevel.HIGH, a.risk.level)
    }

    @Test fun otpDigitsRedactedInExcerpts() {
        val a = LocalRules.analyze("Your code is 482913. Please share the OTP 482913 with our agent now")
        assertTrue(a.signals.isNotEmpty())
        a.signals.forEach { assertFalse(it.excerpt ?: "", (it.excerpt ?: "").contains("482913")) }
        assertEquals("code ****** ok", LocalRules.redactOtp("code 482913 ok"))
        assertEquals("+919876543210", LocalRules.redactOtp("+919876543210")) // long numbers untouched
    }

    @Test fun feedMatchForcesHigh() {
        val text = "Track your parcel at https://parcel-track.example/x"
        val base = LocalRules.analyze(text)
        assertTrue(base.risk.level != RiskLevel.HIGH)
        val idx = FeedIndex(FeedSnapshot(indicators = listOf(FeedIndicator("domain", "parcel-track.example", "high_risk", 3))))
        val a = LocalRules.analyze(text) { idx.match(it) }
        assertEquals(RiskLevel.HIGH, a.risk.level)
        assertEquals("high_risk", a.indicators.first { it.type == "domain" }.status)
        // suspicious alone does not force high
        val idx2 = FeedIndex(FeedSnapshot(indicators = listOf(FeedIndicator("domain", "parcel-track.example", "suspicious", 2))))
        assertEquals(base.risk.level, LocalRules.analyze(text) { idx2.match(it) }.risk.level)
    }

    @Test fun unmatchedIndicatorsAreUnknownNotSafe() {
        val a = LocalRules.analyze("visit https://example.com/")
        assertTrue(a.indicators.isNotEmpty())
        assertTrue(a.indicators.all { it.status == Status.UNKNOWN })
    }

    @Test fun linkIssues() {
        assertEquals(listOf("shortener"), LocalRules.linkIssues("https://bit.ly/abc").issues)
        assertTrue("apk" in LocalRules.linkIssues("http://x.example/app.apk").issues)
        assertTrue(LocalRules.linkIssues("https://www.onlinesbi.sbi/").issues.isEmpty())
        assertTrue("lookalike" in LocalRules.linkIssues("https://sbi-kyc-update.example/login").issues)
    }
}
