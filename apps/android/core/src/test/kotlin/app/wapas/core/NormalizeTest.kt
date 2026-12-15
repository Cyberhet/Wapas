package app.wapas.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NormalizeTest {
    @Test fun phoneIndianForms() {
        assertEquals("+919876543210", Normalize.phone("+91 98765 43210"))
        assertEquals("+919876543210", Normalize.phone("09876543210"))
        assertEquals("+919876543210", Normalize.phone("9876543210"))
        assertEquals("+919876543210", Normalize.phone("(98765)-43210"))
        assertEquals("+919876543210", Normalize.phone("+91-98765-43210"))
    }

    @Test fun phoneOtherE164Kept() {
        assertEquals("+14155550100", Normalize.phone("+1 (415) 555-0100"))
        assertEquals("+4420712345", Normalize.phone("+44 2071 2345"))
    }

    @Test fun phoneInvalid() {
        assertNull(Normalize.phone(""))
        assertNull(Normalize.phone("12345"))
        assertNull(Normalize.phone("+1234567"))           // 7 digits
        assertNull(Normalize.phone("+1234567890123456"))  // 16 digits
        assertNull(Normalize.phone("98765abc10"))
        assertNull(Normalize.phone("5876543210"))         // not an Indian mobile prefix
        assertNull(Normalize.phone(null))
    }

    @Test fun urlRules() {
        val c = Contract.demo
        assertEquals(c.getValue("phish_url"), Normalize.url("https://sbi-kyc-update.example/login?ref=9123"))
        assertEquals("https://sbi-kyc-update.example/login", Normalize.url("HTTPS://SBI-KYC-Update.Example:443/login/#top"))
        assertEquals("http://a.example/X/y", Normalize.url("http://A.example:80/X/y/?q=1"))
        assertEquals("http://a.example:8080/p", Normalize.url("http://a.example:8080/p"))
        assertEquals("https://example.com", Normalize.url(c.getValue("legit_url")))
        assertEquals("https://xn--mnchen-3ya.example/a", Normalize.url("https://münchen.example/a"))
        assertNull(Normalize.url("ftp://example.com/file"))
        assertNull(Normalize.url("javascript:alert(1)"))
        assertNull(Normalize.url("example.com"))
    }

    @Test fun domainRules() {
        assertEquals(Contract.demo.getValue("phish_domain"), Normalize.domain(Contract.demo.getValue("phish_url")))
        assertEquals("example.com", Normalize.domain("https://WWW.Example.com/path"))
        assertEquals("sbi-kyc-update.example", Normalize.domain("sbi-kyc-update.example"))
        assertEquals("xn--mnchen-3ya.example", Normalize.domain("www.münchen.example"))
    }

    @Test fun upiRules() {
        assertEquals(Contract.demo.getValue("upi"), Normalize.upi("  KYC.Refund.Help@OKDemo "))
        assertEquals("a_b-c.d@ybl", Normalize.upi("a_b-c.d@ybl"))
        assertNull(Normalize.upi("x@ybl"))         // local part < 2
        assertNull(Normalize.upi("name@1bank"))    // handle must start with a letter
        assertNull(Normalize.upi("name@b"))        // handle too short
        assertNull(Normalize.upi("no-at-sign"))
    }

    @Test fun guessType() {
        assertEquals(IndicatorType.URL, Normalize.guessType("https://x.example/a"))
        assertEquals(IndicatorType.UPI, Normalize.guessType("kyc.refund.help@okdemo"))
        assertEquals(IndicatorType.PHONE, Normalize.guessType("+91 98765 43210"))
        assertEquals(IndicatorType.DOMAIN, Normalize.guessType("sbi-kyc-update.example"))
        assertEquals(IndicatorType.UPI, Normalize.guessType("upi://pay?pa=a.b@okdemo"))
    }
}
