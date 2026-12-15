package app.wapas.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.nio.file.Files

class FeedAndUpiTest {
    private val page1 = Feed("2026-12-15T10:00:00Z", "c1", listOf(
        FeedIndicator("phone", "+919876543210", "suspicious", 2),
        FeedIndicator("upi", "KYC.Refund.Help@okdemo", "high_risk", 3),
        FeedIndicator("domain", "sbi-kyc-update.example", "verified_malicious", 0),
    ))

    @Test fun mergeNormalisesAndIndexes() {
        val snap = FeedIndex.merge(FeedSnapshot(), page1, "2026-12-15T10:00:05Z")
        assertEquals("c1", snap.cursor)
        assertEquals("2026-12-15T10:00:05Z", snap.lastSyncAt)
        val idx = FeedIndex(snap)
        assertEquals(3, idx.size)
        assertEquals("high_risk", idx.match("upi", "kyc.refund.help@okdemo")?.status)
        assertEquals("verified_malicious", idx.match("domain", "https://www.sbi-kyc-update.example/x")?.status)
    }

    @Test fun incomingCallFormatsMatch() {
        val idx = FeedIndex(FeedIndex.merge(FeedSnapshot(), page1, "t"))
        for (n in listOf("+919876543210", "09876543210", "9876543210", "+91 98765-43210")) {
            assertEquals(n, "suspicious", idx.warningForPhone(n)?.status)
        }
        assertNull(idx.warningForPhone("+919800000000"))
        assertNull(idx.warningForPhone(null))
        assertNull(idx.warningForPhone("PRIVATE"))
    }

    @Test fun incrementalUpdateAndDowngradeRemoval() {
        val s1 = FeedIndex.merge(FeedSnapshot(), page1, "t1")
        val page2 = Feed("2026-12-15T11:00:00Z", "c2", listOf(
            FeedIndicator("phone", "+919876543210", "high_risk", 3),
            FeedIndicator("upi", "kyc.refund.help@okdemo", "unverified_report", 1), // dropped below suspicious
        ))
        val s2 = FeedIndex.merge(s1, page2, "t2")
        val idx = FeedIndex(s2)
        assertEquals("high_risk", idx.match("phone", "9876543210")?.status)
        assertNull(idx.match("upi", "kyc.refund.help@okdemo"))
        assertEquals("c2", s2.cursor)
        assertEquals(2, idx.size)
    }

    @Test fun nonWarningStatusesNeverWarnForCalls() {
        val idx = FeedIndex(FeedSnapshot(indicators = listOf(FeedIndicator("phone", "+919876543210", "unverified_report", 1))))
        assertNull(idx.warningForPhone("9876543210"))
    }

    @Test fun fileStoreRoundTrip() {
        val dir = Files.createTempDirectory("feed").toFile()
        val store = FileFeedStore(java.io.File(dir, "feed.json"))
        assertEquals(0, store.load().indicators.size)
        store.save(FeedIndex.merge(FeedSnapshot(), page1, "t"))
        val again = FileFeedStore(java.io.File(dir, "feed.json")).load()
        assertEquals(3, again.indicators.size)
        assertEquals("c1", again.cursor)
    }

    @Test fun corruptFileStoreFallsBackToEmpty() {
        val f = Files.createTempFile("feed", ".json").toFile()
        f.writeText("{not json")
        assertEquals(0, FileFeedStore(f).load().indicators.size)
    }

    @Test fun upiUriParsing() {
        val p = UpiUri.parse("upi://pay?pa=KYC.Refund.Help@okdemo&pn=Refund%20Desk&am=1.00&cu=INR&tn=KYC+fee")
        assertNotNull(p)
        assertEquals("kyc.refund.help@okdemo", p!!.payeeAddress)
        assertEquals("Refund Desk", p.payeeName)
        assertEquals("1.00", p.amount)
        assertEquals("KYC fee", p.note)
        assertNull(UpiUri.parse("upi://pay?pn=NoAddress"))
        assertNull(UpiUri.parse("https://example.com/?pa=a.b@okdemo"))
        assertEquals("kyc.refund.help@okdemo", UpiUri.idFrom("kyc.refund.help@okdemo"))
        assertEquals("ab@okdemo", UpiUri.idFrom("UPI://PAY?pa=ab@okdemo"))
    }
}
