package app.wapas.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Result of a network call: success, an API error from the server, or the server being unreachable. */
sealed class ApiResult<out T> {
    data class Ok<T>(val value: T, val httpStatus: Int) : ApiResult<T>()
    data class Err(val httpStatus: Int, val code: String, val message: String) : ApiResult<Nothing>()
    data class Offline(val cause: String) : ApiResult<Nothing>()

    fun getOrNull(): T? = (this as? Ok<T>)?.value
}

/**
 * Thin client for the W.A.P.A.S. Network API v1. [tokenProvider] supplies the device token
 * (null when unpaired); the client never invents or trusts account IDs.
 */
class ApiClient(
    baseUrl: String,
    private val tokenProvider: () -> String? = { null },
    client: OkHttpClient? = null,
) {
    val base: HttpUrl = baseUrl.trimEnd('/').toHttpUrl()
    private val http = client ?: OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .callTimeout(20, TimeUnit.SECONDS)
        .build()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    // --- Reachability ---
    /** Public liveness check; never sends the device token. */
    suspend fun health() = exec(Request.Builder().url(url("/health")).get(), Health.serializer(), auth = false)

    // --- Identity ---
    suspend fun createAccount(label: String) =
        post("/v1/accounts", WapasJson.encodeToString(CreateAccountRequest.serializer(), CreateAccountRequest(DeviceInfo(label = label))), DeviceCredentials.serializer(), auth = false)

    suspend fun pair(code: String, label: String) =
        post("/v1/devices/pair", WapasJson.encodeToString(PairRequest.serializer(), PairRequest(code.trim().uppercase(), DeviceInfo(label = label))), DeviceCredentials.serializer(), auth = false)

    suspend fun me() = get(url("/v1/me"), Me.serializer())

    suspend fun privacy() = get(url("/v1/privacy"), Privacy.serializer())

    suspend fun logoutThisDevice(deviceId: String) = delete("/v1/devices/$deviceId")

    // --- Analysis ---
    suspend fun analyzeMessage(text: String, lang: String? = null): ApiResult<Assessment> {
        val body = kotlinx.serialization.json.buildJsonObject {
            put("text", kotlinx.serialization.json.JsonPrimitive(text.take(LocalRules.MAX_TEXT)))
            if (lang != null) put("lang", kotlinx.serialization.json.JsonPrimitive(lang))
        }.toString()
        return post("/v1/analyze/message", body, Assessment.serializer(), auth = false)
    }

    suspend fun lookup(type: String, value: String): ApiResult<IndicatorStatus> {
        val u = base.newBuilder().addPathSegments("v1/indicators/lookup")
            .addQueryParameter("type", type).addQueryParameter("value", value).build()
        return get(u, IndicatorStatus.serializer())
    }

    // --- Collective intelligence ---
    suspend fun report(req: ReportRequest, idempotencyKey: String = UUID.randomUUID().toString()) =
        post("/v1/reports", WapasJson.encodeToString(ReportRequest.serializer(), req), ReportResponse.serializer(), idempotencyKey = idempotencyKey)

    suspend fun feed(since: String?): ApiResult<Feed> {
        val b = base.newBuilder().addPathSegments("v1/intel/feed")
        if (!since.isNullOrEmpty()) b.addQueryParameter("since", since)
        return get(b.build(), Feed.serializer())
    }

    // --- Alerts ---
    suspend fun alerts(since: String? = null): ApiResult<AlertList> {
        val b = base.newBuilder().addPathSegments("v1/alerts")
        if (!since.isNullOrEmpty()) b.addQueryParameter("since", since)
        return get(b.build(), AlertList.serializer())
    }

    suspend fun postAlert(req: AlertRequest) =
        post("/v1/alerts", WapasJson.encodeToString(AlertRequest.serializer(), req), Alert.serializer())

    // --- Incidents ---
    suspend fun createIncident(req: IncidentRequest, idempotencyKey: String = UUID.randomUUID().toString()) =
        post("/v1/incidents", WapasJson.encodeToString(IncidentRequest.serializer(), req), Incident.serializer(), idempotencyKey = idempotencyKey)

    suspend fun addEvidence(incidentId: String, req: EvidenceRequest, idempotencyKey: String = UUID.randomUUID().toString()) =
        post("/v1/incidents/$incidentId/evidence", WapasJson.encodeToString(EvidenceRequest.serializer(), req), Evidence.serializer(), idempotencyKey = idempotencyKey)

    suspend fun deleteIncident(incidentId: String) = delete("/v1/incidents/$incidentId")

    // --- plumbing ---
    private fun url(path: String) = base.newBuilder().addPathSegments(path.trimStart('/')).build()

    private suspend fun <T> get(u: HttpUrl, ser: KSerializer<T>) = exec(Request.Builder().url(u).get(), ser, auth = true)

    private suspend fun <T> post(path: String, body: String, ser: KSerializer<T>, auth: Boolean = true, idempotencyKey: String? = null): ApiResult<T> {
        val b = Request.Builder().url(url(path)).post(body.toRequestBody(jsonType))
        if (idempotencyKey != null) b.header("Idempotency-Key", idempotencyKey)
        return exec(b, ser, auth)
    }

    private suspend fun delete(path: String): ApiResult<Unit> = withContext(Dispatchers.IO) {
        val b = Request.Builder().url(url(path)).delete()
        tokenProvider()?.let { b.header("Authorization", "Bearer $it") }
        try {
            http.newCall(b.build()).execute().use { r ->
                if (r.isSuccessful) ApiResult.Ok(Unit, r.code) else error(r.code, r.body?.string())
            }
        } catch (e: IOException) {
            ApiResult.Offline(e.message ?: e.javaClass.simpleName)
        }
    }

    private suspend fun <T> exec(b: Request.Builder, ser: KSerializer<T>, auth: Boolean): ApiResult<T> = withContext(Dispatchers.IO) {
        b.header("Accept", "application/json")
        if (auth) tokenProvider()?.let { b.header("Authorization", "Bearer $it") }
        try {
            http.newCall(b.build()).execute().use { r ->
                val text = r.body?.string().orEmpty()
                if (!r.isSuccessful) return@use error(r.code, text)
                try {
                    ApiResult.Ok(WapasJson.decodeFromString(ser, text), r.code)
                } catch (e: Exception) {
                    ApiResult.Err(r.code, "bad_response", "Unexpected response from server")
                }
            }
        } catch (e: IOException) {
            ApiResult.Offline(e.message ?: e.javaClass.simpleName)
        }
    }

    private fun error(code: Int, body: String?): ApiResult.Err {
        val detail = runCatching { WapasJson.decodeFromString(ApiErrorBody.serializer(), body.orEmpty()).error }.getOrNull()
        return ApiResult.Err(code, detail?.code ?: "http_$code", detail?.message ?: "HTTP $code")
    }
}
