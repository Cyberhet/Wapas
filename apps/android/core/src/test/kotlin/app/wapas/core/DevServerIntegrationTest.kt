package app.wapas.core

import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * Hits the real dev server (default http://127.0.0.1:8766, override with -Dwapas.devServer=…).
 * Skipped cleanly when the server or the /v1 network API is not reachable.
 */
class DevServerIntegrationTest {
    private val base = System.getProperty("wapas.devServer") ?: "http://127.0.0.1:8766"

    @Before fun requireServer() {
        val c = OkHttpClient.Builder().connectTimeout(2, TimeUnit.SECONDS).readTimeout(5, TimeUnit.SECONDS).build()
        val up = runCatching {
            c.newCall(Request.Builder().url("$base/health").build()).execute().use { it.isSuccessful }
        }.getOrDefault(false)
        assumeTrue("dev server not reachable at $base", up)
    }

    @Test fun createAnalyzeReportSync() = runBlocking {
        val creds = MemoryCredentialStore()
        val repo = WapasRepository(ApiClient(base, { creds.load()?.deviceToken }), creds, MemoryFeedStore())

        val acc = repo.createAccount("android-integration-test")
        assumeTrue("POST /v1/accounts not available yet: $acc", acc is ApiResult.Ok)
        val me = repo.api.me()
        assertTrue("me: $me", me is ApiResult.Ok)
        assertEquals((acc as ApiResult.Ok).value.accountId, (me as ApiResult.Ok).value.accountId)

        val check = repo.checkMessage(Contract.demo.getValue("sms"))
        assertFalse("analyze fell back offline: ${check.offlineReason}", check.offline)
        assertEquals(RiskLevel.HIGH, check.assessment.risk.level)
        assertTrue(check.assessment.signals.isNotEmpty())
        // Our normalisation must agree with the server's for the demo indicators.
        val serverInds = check.assessment.indicators.map { Indicator(it.type, it.value) }.toSet()
        for (ind in LocalRules.extractIndicators(Contract.demo.getValue("sms")).filter { it.type == "url" || it.type == "domain" }) {
            assertTrue("server indicators $serverInds missing $ind", ind in serverInds)
        }

        val key = UUID.randomUUID().toString()
        // Unique test indicator so repeated runs don't collide with the 24 h duplicate rule.
        val upi = "it.${UUID.randomUUID().toString().take(8)}@okdemo"
        val rep = repo.report(Indicator("upi", upi), "payment_fraud", idempotencyKey = key)
        assertTrue("report: $rep", rep is ApiResult.Ok)
        assertEquals(201, (rep as ApiResult.Ok).httpStatus)
        val again = repo.report(Indicator("upi", upi), "payment_fraud", idempotencyKey = key)
        assertTrue("idempotent replay: $again", again is ApiResult.Ok)
        assertEquals(rep.value.reportId, (again as ApiResult.Ok).value.reportId)
        assertEquals(200, again.httpStatus)

        val look = repo.lookup("upi", upi)
        assertFalse(look.offline)
        assertEquals(Status.UNVERIFIED_REPORT, look.status.status)

        val sync = repo.syncFeed()
        assertTrue("feed: $sync", sync is ApiResult.Ok)
        // A single report never reaches the distributed feed.
        assertFalse(repo.feed().indicators.any { it.value == upi })
        assertTrue(repo.feed().lastSyncAt != null)

        val alerts = repo.alerts()
        assertTrue("alerts: $alerts", alerts is ApiResult.Ok)

        val inc = repo.createIncidentFromMessage("Integration test SMS", Contract.demo.getValue("sms"), check.assessment)
        assertTrue("incident: $inc", inc is ApiResult.Ok)
        assertTrue((inc as ApiResult.Ok).value.incidentId.startsWith("inc_"))

        repo.unpair()
        assertFalse(repo.isPaired)
    }

    /** Client normalisation must equal the server's (the server is authoritative). */
    @Test fun normalisationMatchesServer() = runBlocking {
        val api = ApiClient(base)
        val cases = listOf(
            "phone" to "+91 98765 43210", "phone" to "09876543210", "phone" to "9876543210", "phone" to "+1 (415) 555-0100",
            "phone" to "12345", "phone" to "5876543210",
            "url" to "HTTPS://SBI-KYC-Update.Example:443/login/?ref=1#x", "url" to "http://a.example:8080/p/", "url" to "https://example.com/",
            "url" to "https://münchen.example/a", "url" to "ftp://example.com/x",
            "domain" to "https://WWW.Example.com/path", "domain" to "sbi-kyc-update.example", "domain" to "www.münchen.example",
            "upi" to "  KYC.Refund.Help@OKDemo ", "upi" to "x@ybl", "upi" to "name@1bank",
        )
        val mismatches = mutableListOf<String>()
        for ((type, raw) in cases) {
            val r = api.lookup(type, raw)
            assumeTrue("lookup unavailable: $r", r is ApiResult.Ok || r is ApiResult.Err)
            val local = Normalize.indicator(type, raw)
            if (r is ApiResult.Ok) {
                val server = if (r.value.valid) r.value.indicator.value else null
                if (server != local) mismatches += "$type '$raw': server=$server local=$local"
            } else if (local != null) {
                mismatches += "$type '$raw': server rejected ($r) local=$local"
            }
        }
        assertTrue(mismatches.joinToString("\n"), mismatches.isEmpty())
    }
}
