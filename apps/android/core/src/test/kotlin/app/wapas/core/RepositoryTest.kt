package app.wapas.core

import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Instant
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class RepositoryTest {
    private lateinit var server: MockWebServer
    private lateinit var creds: MemoryCredentialStore
    private lateinit var feed: MemoryFeedStore
    private lateinit var repo: WapasRepository

    @Before fun setUp() {
        server = MockWebServer().apply { start() }
        creds = MemoryCredentialStore()
        feed = MemoryFeedStore()
        val api = ApiClient(server.url("/").toString(), { creds.load()?.deviceToken })
        repo = WapasRepository(api, creds, feed) { Instant.parse("2026-12-15T16:00:00Z") }
    }

    @After fun tearDown() { server.shutdown() }

    private fun json(code: Int, body: String) = MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Test fun createAccountStoresTokenAndSendsAndroidPlatform() = runBlocking {
        server.enqueue(json(201, """{"account_id":"acc_1","device_id":"dev_1","device_token":"tok"}"""))
        val r = repo.createAccount("Pixel")
        assertTrue(r is ApiResult.Ok)
        assertEquals("tok", creds.load()?.deviceToken)
        val req = server.takeRequest()
        assertEquals("/v1/accounts", req.path)
        assertNull(req.getHeader("Authorization"))
        assertTrue(req.body.readUtf8().contains("\"platform\":\"android\""))
    }

    @Test fun healthIsPublicAndParsed() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "secret-token"))
        server.enqueue(json(200, """{"ok": true, "engine": "1.0.0", "packs": "2026-11-28.1"}"""))
        val r = repo.health()
        assertTrue(r is ApiResult.Ok && r.value.ok)
        assertEquals("1.0.0", (r as ApiResult.Ok).value.engine)
        val req = server.takeRequest()
        assertEquals("/health", req.path)
        assertNull(req.getHeader("Authorization"))
    }

    @Test fun healthReportsUnreachableServer() = runBlocking {
        server.shutdown()
        assertTrue(repo.health() is ApiResult.Offline)
    }

    @Test fun pairUppercasesCode() = runBlocking {
        server.enqueue(json(201, """{"account_id":"acc_1","device_id":"dev_2","device_token":"tok2"}"""))
        repo.pair(" abcd2345 ", "Pixel")
        val body = server.takeRequest().body.readUtf8()
        assertTrue(body, body.contains("\"code\":\"ABCD2345\""))
        assertEquals("dev_2", creds.load()?.deviceId)
    }

    @Test fun pairErrorDoesNotStoreCredentials() = runBlocking {
        server.enqueue(json(404, """{"error":{"code":"not_found","message":"Code expired"}}"""))
        val r = repo.pair("ZZZZZZZZ", "Pixel")
        assertTrue(r is ApiResult.Err)
        assertEquals("not_found", (r as ApiResult.Err).code)
        assertNull(creds.load())
    }

    @Test fun reportSendsIdempotencyKeyAuthAndNormalisedIndicator() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(201, """{"report_id":"rep_1","duplicate":false,"indicator_status":{"indicator":{"type":"phone","value":"+919876543210"},"valid":true,"status":"unverified_report","report_count":1}}"""))
        val r = repo.report(Indicator("phone", "098765 43210"), "impersonation", note = "called me", idempotencyKey = "k-1")
        assertEquals("unverified_report", (r as ApiResult.Ok).value.indicatorStatus?.status)
        val req = server.takeRequest()
        assertEquals("/v1/reports", req.path)
        assertEquals("k-1", req.getHeader("Idempotency-Key"))
        assertEquals("Bearer tok", req.getHeader("Authorization"))
        val body = req.body.readUtf8()
        assertTrue(body, body.contains("\"value\":\"+919876543210\""))
        assertTrue(body, body.contains("\"source_platform\":\"android\""))
    }

    @Test fun feedSyncIsIncremental() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(200, """{"generated_at":"2026-12-15T15:00:00Z","cursor":"c1","indicators":[{"type":"phone","value":"+919876543210","status":"suspicious","report_count":2,"updated_at":"x"}]}"""))
        server.enqueue(json(200, """{"generated_at":"2026-12-15T15:30:00Z","cursor":"c2","indicators":[]}"""))
        repo.syncFeed()
        assertEquals("/v1/intel/feed", server.takeRequest().path)
        val r = repo.syncFeed()
        assertEquals("/v1/intel/feed?since=c1", server.takeRequest().path)
        val snap = (r as ApiResult.Ok).value
        assertEquals("2026-12-15T15:30:00Z", snap.generatedAt)
        assertEquals("2026-12-15T16:00:00Z", snap.lastSyncAt)
        assertEquals(1, snap.indicators.size)
    }

    @Test fun feedSyncFailureKeepsCache() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        feed.save(FeedSnapshot("g", "c9", "t", listOf(FeedIndicator("upi", "ab@okdemo", "suspicious", 2))))
        server.enqueue(json(500, """{"error":{"code":"internal","message":"boom"}}"""))
        assertTrue(repo.syncFeed() is ApiResult.Err)
        assertEquals(1, repo.feed().indicators.size)
        assertEquals("c9", repo.feed().cursor)
    }

    @Test fun revokedTokenClearsSavedFeed() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        feed.save(FeedSnapshot("g", "c9", "t", listOf(FeedIndicator("upi", "ab@okdemo", "suspicious", 2))))
        server.enqueue(json(401, """{"error":{"code":"unauthorized","message":"invalid or revoked token"}}"""))
        assertTrue(repo.syncFeed() is ApiResult.Err)
        assertFalse(repo.isPaired)
        assertEquals(FeedSnapshot(), feed.load())
    }

    @Test fun unlinkClearsTheFeedEvenIfServerRevocationFails() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        feed.save(FeedSnapshot("g", "c9", "t", listOf(FeedIndicator("upi", "ab@okdemo", "suspicious", 2))))
        server.enqueue(json(500, "{}"))

        repo.unpair()

        assertFalse(repo.isPaired)
        assertEquals(FeedSnapshot(), feed.load())
        assertNull(repo.feedIndex().match("upi", "ab@okdemo"))
        val revoke = server.takeRequest()
        assertEquals("DELETE", revoke.method)
        assertEquals("/v1/devices/dev_1", revoke.path)
    }

    @Test fun relinkStartsFullSyncAndIgnoresLegacyUnlinkedSnapshot() = runBlocking {
        feed.save(FeedSnapshot("g", "c9", "t", listOf(FeedIndicator("upi", "ab@okdemo", "suspicious", 2))))
        assertEquals(FeedSnapshot(), repo.feed())
        server.enqueue(json(201, """{"account_id":"acc_2","device_id":"dev_2","device_token":"tok2"}"""))
        server.enqueue(json(200, """{"cursor":"fresh","indicators":[]}"""))

        repo.pair("ABCD2345", "Pixel")
        assertEquals("/v1/devices/pair", server.takeRequest().path)
        assertEquals(FeedSnapshot(), feed.load())
        assertTrue(repo.syncFeed() is ApiResult.Ok)
        assertEquals("/v1/intel/feed", server.takeRequest().path)
    }

    @Test fun delayedSyncCannotRestoreFeedAfterUnlink() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        val allowFeedResponse = CountDownLatch(1)
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                if (request.path == "/v1/intel/feed") {
                    check(allowFeedResponse.await(5, TimeUnit.SECONDS))
                    return json(200, """{"cursor":"c1","indicators":[]}""")
                }
                return MockResponse().setResponseCode(204)
            }
        }

        val sync = async { repo.syncFeed() }
        try {
            yield()
            assertEquals("/v1/intel/feed", server.takeRequest(3, TimeUnit.SECONDS)?.path)
            repo.unpair()
        } finally {
            allowFeedResponse.countDown()
        }

        assertTrue(sync.await() is ApiResult.Err)
        assertEquals(FeedSnapshot(), feed.load())
    }

    @Test fun serverErrorKeepsToken() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(500, """{"error":{"code":"internal","message":"boom"}}"""))
        server.enqueue(json(429, """{"error":{"code":"rate_limited","message":"slow down"}}"""))
        assertTrue(repo.alerts() is ApiResult.Err)
        assertTrue(repo.report(Indicator("url", "https://a.example/x"), "phishing") is ApiResult.Err)
        assertTrue(repo.isPaired)
    }

    @Test fun onlineAnalysisIsUsedWhenAvailable() = runBlocking {
        server.enqueue(json(200, """{"engine":"deterministic-rules","engine_version":"net-1","risk":{"level":"high","score":78},"signals":[{"id":"otp_request","label":"Asks for an OTP","weight":30}],"indicators":[],"advice":[],"advice_hi":[],"disclaimer":"Rule-based check."}"""))
        val out = repo.checkMessage("share the otp")
        assertFalse(out.offline)
        assertEquals("net-1", out.assessment.engineVersion)
        assertNull(server.takeRequest().getHeader("Authorization"))
    }

    @Test fun analysisFallsBackOfflineWhenUnreachable() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.shutdown()
        feed.save(FeedSnapshot("2026-12-15T15:00:00Z", "c", "t", listOf(FeedIndicator("domain", "sbi-kyc-update.example", "suspicious", 2))))
        val out = repo.checkMessage(Contract.demo.getValue("sms"))
        assertTrue(out.offline)
        assertEquals(LocalRules.ENGINE_VERSION, out.assessment.engineVersion)
        assertEquals(RiskLevel.HIGH, out.assessment.risk.level)
        assertEquals("suspicious", out.assessment.indicators.first { it.type == "domain" }.status)
    }

    @Test fun lookupFallsBackToCacheWithHonestUnknown() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.shutdown()
        feed.save(FeedSnapshot("2026-12-15T15:00:00Z", "c", "t", listOf(FeedIndicator("upi", "ab@okdemo", "high_risk", 3))))
        val hit = repo.lookup("upi", "AB@okdemo")
        assertTrue(hit.offline)
        assertEquals("high_risk", hit.status.status)
        assertEquals("2026-12-15T15:00:00Z", hit.cacheGeneratedAt)
        val miss = repo.lookup("upi", "zz@okdemo")
        assertEquals(Status.UNKNOWN, miss.status.status)
        assertTrue(miss.status.explanation!!.contains("does not mean it is safe"))
    }

    @Test fun lookupOnlineEncodesQuery() = runBlocking {
        server.enqueue(json(200, """{"indicator":{"type":"phone","value":"+919876543210"},"valid":true,"status":"no_known_reports","report_count":0}"""))
        val out = repo.lookup("phone", "98765 43210")
        assertFalse(out.offline)
        assertEquals("no_known_reports", out.status.status)
        assertEquals("/v1/indicators/lookup?type=phone&value=%2B919876543210", server.takeRequest().path)
    }

    @Test fun warningAlertRespectsPrivacy() = runBlocking {
        assertFalse(repo.recordWarningShown("t", null, "high")) // unpaired: nothing sent
        assertEquals(0, server.requestCount)
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(200, """{"share_reports":true,"log_encounters":false,"evidence_retention_days":90}"""))
        assertFalse(repo.recordWarningShown("t", null, "high"))
        assertEquals(1, server.requestCount) // only the privacy read
    }

    @Test fun warningAlertPostedWhenAllowed() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(200, """{"share_reports":true,"log_encounters":true,"evidence_retention_days":90}"""))
        server.enqueue(json(201, """{"alert_id":"alr_1","kind":"warning_shown","title":"t"}"""))
        assertTrue(repo.recordWarningShown("Suspicious caller", Indicator("phone", "+919876543210"), null))
        server.takeRequest()
        val post = server.takeRequest()
        assertEquals("/v1/alerts", post.path)
        assertTrue(post.body.readUtf8().contains("\"kind\":\"warning_shown\""))
    }

    @Test fun incidentFromMessageRedactsOtpAndAttachesExplanation() = runBlocking {
        creds.save(DeviceCredentials("acc_1", "dev_1", "tok"))
        server.enqueue(json(201, """{"incident_id":"inc_1","title":"x","status":"open"}"""))
        server.enqueue(json(201, """{"evidence_id":"evd_1","kind":"message_text","origin":"original"}"""))
        server.enqueue(json(201, """{"evidence_id":"evd_2","kind":"note","origin":"generated"}"""))
        val text = "Share OTP 482913 now at https://sbi-kyc-update.example/login"
        val r = repo.createIncidentFromMessage("Suspicious SMS", text, LocalRules.analyze(text))
        assertEquals("inc_1", (r as ApiResult.Ok).value.incidentId)
        val inc = server.takeRequest()
        assertNotNull(inc.getHeader("Idempotency-Key"))
        assertTrue(inc.body.readUtf8().contains("sbi-kyc-update.example"))
        val ev = server.takeRequest().body.readUtf8()
        assertFalse(ev, ev.contains("482913"))
        assertTrue(ev.contains("\"origin\":\"original\""))
        assertTrue(server.takeRequest().body.readUtf8().contains("\"origin\":\"generated\""))
        assertEquals("http://10.0.2.2:8765/?incident=inc_1#recover", WapasRepository.recoveryUrl("http://10.0.2.2:8765/", "inc_1"))
    }
}
