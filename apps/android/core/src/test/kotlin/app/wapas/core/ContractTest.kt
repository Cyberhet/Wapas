package app.wapas.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** Reads packages/contracts/network.json (read-only) so the app's enums cannot drift from the contract. */
object Contract {
    val json: JsonObject by lazy {
        val dir = System.getProperty("wapas.contractsDir") ?: "../../../packages/contracts"
        Json.parseToJsonElement(File(dir, "network.json").readText()).jsonObject
    }
    fun list(key: String) = json.getValue(key).jsonArray.map { it.jsonPrimitive.content }
    val demo: Map<String, String> by lazy {
        json.getValue("demo").jsonObject.mapValues { it.value.jsonPrimitive.content }
    }
}

class ContractTest {
    @Test fun enumsMatchContract() {
        assertEquals(Contract.list("statuses"), Status.ALL)
        assertEquals(Contract.list("risk_levels"), RiskLevel.ALL)
        assertEquals(Contract.list("indicator_types"), IndicatorType.ALL)
        assertEquals(Contract.list("report_categories"), ReportCategory.ALL)
        assert(Platform.ANDROID in Contract.list("platforms"))
    }

    @Test fun levelThresholds() {
        assertEquals("none_found", RiskLevel.fromScore(0))
        assertEquals("low", RiskLevel.fromScore(1))
        assertEquals("low", RiskLevel.fromScore(29))
        assertEquals("medium", RiskLevel.fromScore(30))
        assertEquals("medium", RiskLevel.fromScore(59))
        assertEquals("high", RiskLevel.fromScore(60))
    }

    @Test fun statusMapping() {
        assert(!Status.isWarning("unknown"))
        assert(!Status.isWarning("no_known_reports"))
        assert(!Status.isWarning("unverified_report"))
        assert(Status.isWarning("suspicious"))
        assert(Status.isWarning("high_risk"))
        assert(Status.isWarning("verified_malicious"))
        assert(!Status.forcesHigh("suspicious"))
        assert(Status.forcesHigh("high_risk"))
        assertEquals("high_risk", Status.worst(listOf("suspicious", "high_risk", "unknown")))
        assertEquals(0, Status.severity("something_new"))
    }
}
