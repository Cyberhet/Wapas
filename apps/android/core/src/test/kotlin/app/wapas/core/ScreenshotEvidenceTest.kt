package app.wapas.core

import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.nio.file.Files

class ScreenshotEvidenceTest {
    private lateinit var server: MockWebServer
    private lateinit var tempDir: File

    private val validPng = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00)
    private val validJpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 0x00, 0x10)
    private val validWebp = byteArrayOf(
        0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
        0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
    )

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        tempDir = Files.createTempDirectory("wapas-evd-test").toFile()
    }

    @After
    fun tearDown() {
        server.shutdown()
        tempDir.deleteRecursively()
    }

    private fun repo(creds: DeviceCredentials? = DeviceCredentials("acc_1", "dev_1", "tok_1")): WapasRepository {
        val store = MemoryCredentialStore(creds)
        return WapasRepository(
            ApiClient(server.url("/").toString(), { store.load()?.deviceToken }),
            store,
            FileFeedStore(File(tempDir, "feed.json")),
        )
    }

    @Test
    fun `validates PNG, JPEG and WebP magic bytes and rejects invalid inputs`() {
        assertTrue(ScreenshotEvidence.validate(validPng, "image/png") is ScreenshotEvidence.Validation.Valid)
        assertTrue(ScreenshotEvidence.validate(validJpeg, "image/jpeg") is ScreenshotEvidence.Validation.Valid)
        assertTrue(ScreenshotEvidence.validate(validWebp, "image/webp") is ScreenshotEvidence.Validation.Valid)

        assertEquals(
            ScreenshotEvidence.Validation.Invalid(ScreenshotEvidence.RejectReason.EMPTY),
            ScreenshotEvidence.validate(byteArrayOf()),
        )
        assertEquals(
            ScreenshotEvidence.Validation.Invalid(ScreenshotEvidence.RejectReason.UNSUPPORTED_FORMAT),
            ScreenshotEvidence.validate("<html>not an image</html>".toByteArray(), "image/png"),
        )
        assertEquals(
            ScreenshotEvidence.Validation.Invalid(ScreenshotEvidence.RejectReason.UNSUPPORTED_FORMAT),
            ScreenshotEvidence.validate(validPng, "image/jpeg"),
        )
        val oversized = validPng + ByteArray(ScreenshotEvidence.MAX_BYTES)
        assertEquals(
            ScreenshotEvidence.Validation.Invalid(ScreenshotEvidence.RejectReason.TOO_LARGE),
            ScreenshotEvidence.validate(oversized, "image/png"),
        )
    }

    @Test
    fun `report without screenshot sends only report request`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody(
            """{"report_id":"rep_1","duplicate":false,"indicator_status":{"indicator":{"type":"domain","value":"bad.example"},"valid":true,"status":"unverified_report","report_count":1,"independent_reporters":1}}""",
        ))
        val r = repo().submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.DOMAIN, "bad.example"),
            category = "phishing",
            note = "Suspicious link",
            screenshot = null,
        )
        assertTrue(r is ReportSubmissionResult.Success)
        val ok = r as ReportSubmissionResult.Success
        assertFalse(ok.screenshotAttached)
        assertNull(ok.incidentId)
        assertEquals(1, server.requestCount)
        assertEquals("/v1/reports", server.takeRequest().path)
    }

    @Test
    fun `report with screenshot creates private incident, uploads evidence, and associates report`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"incident_id":"inc_new","title":"t","status":"open"}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"evidence_id":"evd_1","kind":"screenshot","origin":"original","size_bytes":10}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody(
            """{"report_id":"rep_2","duplicate":false,"indicator_status":{"indicator":{"type":"phone","value":"+919876500000"},"valid":true,"status":"unverified_report","report_count":1,"independent_reporters":1}}""",
        ))

        val r = repo().submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.PHONE, "9876500000"),
            category = "otp_request",
            note = "Asked for OTP",
            screenshot = ScreenshotPayload(validPng, "image/png"),
        )
        assertTrue(r is ReportSubmissionResult.Success)
        val ok = r as ReportSubmissionResult.Success
        assertTrue(ok.screenshotAttached)
        assertEquals("inc_new", ok.incidentId)

        val req1 = server.takeRequest()
        val req2 = server.takeRequest()
        val req3 = server.takeRequest()
        assertEquals("/v1/incidents", req1.path)
        assertEquals("/v1/incidents/inc_new/evidence", req2.path)
        val evdBody = req2.body.readUtf8()
        assertTrue(evdBody.contains(""""kind":"screenshot""""))
        assertTrue(evdBody.contains(""""origin":"original""""))
        assertTrue(evdBody.contains(""""mime_type":"image/png""""))
        assertTrue(evdBody.contains(""""content_base64":"""))

        assertEquals("/v1/reports", req3.path)
        val repBody = req3.body.readUtf8()
        assertTrue(repBody.contains(""""incident_id":"inc_new""""))
        assertTrue(repBody.contains(""""category":"otp_request""""))
        assertFalse(repBody.contains("content_base64"))
    }

    @Test
    fun `reuses existing incident without creating a new one`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"evidence_id":"evd_2","kind":"screenshot","origin":"original","size_bytes":6}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody(
            """{"report_id":"rep_3","duplicate":false,"indicator_status":{"indicator":{"type":"upi","value":"scam@upi"},"valid":true,"status":"unverified_report","report_count":1,"independent_reporters":1}}""",
        ))

        val r = repo().submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.UPI, "scam@upi"),
            category = "payment_fraud",
            existingIncidentId = "inc_existing",
            screenshot = ScreenshotPayload(validJpeg, "image/jpeg"),
        )
        assertTrue(r is ReportSubmissionResult.Success)
        assertEquals("inc_existing", (r as ReportSubmissionResult.Success).incidentId)
        assertEquals(2, server.requestCount)
        assertEquals("/v1/incidents/inc_existing/evidence", server.takeRequest().path)
        assertEquals("/v1/reports", server.takeRequest().path)
    }

    @Test
    fun `evidence upload failure cleans up newly created incident`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"incident_id":"inc_temp","title":"t","status":"open"}"""))
        server.enqueue(MockResponse().setResponseCode(500).setBody("""{"error":{"code":"server_error","message":"boom"}}"""))
        server.enqueue(MockResponse().setResponseCode(204))

        val r = repo().submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.DOMAIN, "bad.example"),
            category = "phishing",
            screenshot = ScreenshotPayload(validPng, "image/png"),
        )
        assertTrue(r is ReportSubmissionResult.EvidenceFailed)
        assertEquals("/v1/incidents", server.takeRequest().path)
        assertEquals("/v1/incidents/inc_temp/evidence", server.takeRequest().path)
        val del = server.takeRequest()
        assertEquals("DELETE", del.method)
        assertEquals("/v1/incidents/inc_temp", del.path)
    }

    @Test
    fun `report failure after evidence upload preserves uploaded incident for retry`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"incident_id":"inc_keep","title":"t","status":"open"}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"evidence_id":"evd_3","kind":"screenshot","origin":"original","size_bytes":10}"""))
        server.enqueue(MockResponse().setResponseCode(429).setBody("""{"error":{"code":"rate_limited","message":"slow down"}}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody(
            """{"report_id":"rep_4","duplicate":false,"indicator_status":{"indicator":{"type":"domain","value":"bad.example"},"valid":true,"status":"unverified_report","report_count":1,"independent_reporters":1}}""",
        ))

        val r = repo()
        val first = r.submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.DOMAIN, "bad.example"),
            category = "phishing",
            screenshot = ScreenshotPayload(validPng, "image/png"),
        )
        assertTrue(first is ReportSubmissionResult.ReportFailedAfterEvidence)
        val failed = first as ReportSubmissionResult.ReportFailedAfterEvidence
        assertEquals("inc_keep", failed.uploadedIncidentId)

        val retry = r.submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.DOMAIN, "bad.example"),
            category = "phishing",
            alreadyUploadedIncidentId = failed.uploadedIncidentId,
            alreadyCreatedNewIncident = failed.createdNewIncident,
            screenshot = ScreenshotPayload(validPng, "image/png"),
        )
        assertTrue(retry is ReportSubmissionResult.Success)
        assertEquals(4, server.requestCount)
    }

    @Test
    fun `duplicate report cleans up temporary incident and does not claim screenshot attached`() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"incident_id":"inc_dup","title":"t","status":"open"}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"evidence_id":"evd_4","kind":"screenshot","origin":"original","size_bytes":10}"""))
        server.enqueue(MockResponse().setResponseCode(200).setBody(
            """{"report_id":"rep_old","duplicate":true,"indicator_status":{"indicator":{"type":"domain","value":"bad.example"},"valid":true,"status":"unverified_report","report_count":1,"independent_reporters":1}}""",
        ))
        server.enqueue(MockResponse().setResponseCode(204))

        val r = repo().submitReportWithOptionalScreenshot(
            indicator = Indicator(IndicatorType.DOMAIN, "bad.example"),
            category = "phishing",
            screenshot = ScreenshotPayload(validPng, "image/png"),
        )
        assertTrue(r is ReportSubmissionResult.Success)
        val ok = r as ReportSubmissionResult.Success
        assertTrue(ok.response.duplicate)
        assertFalse(ok.screenshotAttached)
        assertNull(ok.incidentId)
        assertEquals(4, server.requestCount)
    }
}
