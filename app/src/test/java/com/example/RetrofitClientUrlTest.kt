package com.example

import com.example.data.FarmRepository
import com.example.data.network.AlertItemDto
import com.example.data.network.AlertPreferencesDto
import com.example.data.network.AlertReadAllRequestDto
import com.example.data.network.AlertReadResponseDto
import com.example.data.network.AlertRefreshRequestDto
import com.example.data.network.AlertTokenRegisterRequestDto
import com.example.data.network.AlertsListResponseDto
import com.example.data.network.ApiService
import com.example.data.network.AppReleaseCheckResponseDto
import com.example.data.network.DiagnoseRequestDto
import com.example.data.network.DiagnosisHistoryResponseDto
import com.example.data.network.DiagnosisResponseDto
import com.example.data.network.ExpertCaseDto
import com.example.data.network.ExpertCasesResponseDto
import com.example.data.network.ExpertSubmitRequestDto
import com.example.data.network.ExpertSubmitResponseDto
import com.example.data.network.ExpertVerdictRequestDto
import com.example.data.network.ExpertVerdictResponseDto
import com.example.data.network.FollowUpRequestDto
import com.example.data.network.FollowUpResponseDto
import com.example.data.network.MandiLatestResponseDto
import com.example.data.network.MandiLocationsResponseDto
import com.example.data.network.MarketTrendsResponseDto
import com.example.data.network.NearbyMarketsResponseDto
import com.example.data.network.NotificationOptOutResponseDto
import com.example.data.network.NotificationRegisterRequestDto
import com.example.data.network.NotificationRegisterResponseDto
import com.example.data.network.OcrSeedTagRequestDto
import com.example.data.network.OcrSeedTagResponseDto
import com.example.data.network.ReferenceAllResponseDto
import com.example.data.network.RetrofitClient
import com.squareup.moshi.JsonDataException
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLException

class RetrofitClientUrlTest {

    @Test
    fun resolveEndpointUrl_handlesEmulatorPhysicalAndReleaseCorrectly() {
        // Emulator debug keeps 10.0.2.2
        assertEquals(
            "http://10.0.2.2:3001/",
            RetrofitClient.resolveEndpointUrl("http://10.0.2.2:3001", isDebug = true, isEmulatorDevice = true)
        )

        // Physical device debug accepts explicit LAN IP verbatim (no silent rewrite to 127.0.0.1!)
        assertEquals(
            "http://192.168.0.110:3001/",
            RetrofitClient.resolveEndpointUrl("http://192.168.0.110:3001", isDebug = true, isEmulatorDevice = false)
        )

        // Physical device debug accepts explicit 127.0.0.1 when developer intends adb reverse
        assertEquals(
            "http://127.0.0.1:3001/",
            RetrofitClient.resolveEndpointUrl("http://127.0.0.1:3001/", isDebug = true, isEmulatorDevice = false)
        )

        // Physical device debug does NOT silently rewrite 10.0.2.2 -> 127.0.0.1; fails clearly!
        var threwForUnconfiguredEmulatorUrl = false
        try {
            RetrofitClient.resolveEndpointUrl("http://10.0.2.2:3001/", isDebug = true, isEmulatorDevice = false)
        } catch (e: IllegalStateException) {
            threwForUnconfiguredEmulatorUrl = true
            assertTrue(e.message!!.contains("DEBUG_API_BASE_URL"))
        }
        assertTrue(threwForUnconfiguredEmulatorUrl)

        // Release accepts HTTPS
        assertEquals(
            "https://api.example.org/",
            RetrofitClient.resolveEndpointUrl("https://api.example.org", isDebug = false, isEmulatorDevice = false)
        )

        // Release strictly rejects HTTP cleartext
        var threwForReleaseHttp = false
        try {
            RetrofitClient.resolveEndpointUrl("http://192.168.0.110:3001/", isDebug = false, isEmulatorDevice = false)
        } catch (_: IllegalStateException) {
            threwForReleaseHttp = true
        }
        assertTrue(threwForReleaseHttp)
    }

    @Test
    fun sanitizeUrlForLog_stripsQueryStrings() {
        assertEquals(
            "https://api.example.org/api/alerts",
            RetrofitClient.sanitizeUrlForLog("https://api.example.org/api/alerts?district=Haveri&token=secret")
        )
    }

    @Test
    fun describeNetworkFailure_distinguishesErrorsAndProtectsReleaseDetails() {
        val refusedDebug = RetrofitClient.describeNetworkFailure(
            ConnectException("Failed to connect to /127.0.0.1:3001"),
            "http://127.0.0.1:3001/",
            isDebug = true
        )
        assertTrue(refusedDebug.contains("adb -s <serial> reverse"))

        val refusedRelease = RetrofitClient.describeNetworkFailure(
            ConnectException("Failed to connect to /127.0.0.1:3001"),
            "https://internal.secret.local/",
            isDebug = false
        )
        assertFalse(refusedRelease.contains("127.0.0.1"))
        assertFalse(refusedRelease.contains("internal.secret.local"))

        assertTrue(
            RetrofitClient.describeNetworkFailure(SocketTimeoutException("timeout"), "http://192.168.0.110:3001/", isDebug = true)
                .contains("timed out")
        )
        assertTrue(
            RetrofitClient.describeNetworkFailure(UnknownHostException("no host"), "https://bad.invalid/", isDebug = true)
                .contains("resolve")
        )
        assertTrue(
            RetrofitClient.describeNetworkFailure(SSLException("bad cert"), "https://bad.invalid/", isDebug = true)
                .contains("TLS/SSL")
        )
        assertTrue(
            RetrofitClient.describeNetworkFailure(JsonDataException("bad json"), "http://10.0.2.2:3001/", isDebug = true)
                .contains("response format")
        )
    }

    @Test
    fun farmRepository_refreshAlerts_mapsRealResponseAndReportsOfflineHonestly() = runBlocking {
        var shouldFail = false
        var hitDistrict = ""
        val fakeApi = object : ApiService {
            override suspend fun diagnose(idempotencyKey: String, request: DiagnoseRequestDto) = error("unused")
            override suspend fun diagnoseFollowUp(idempotencyKey: String, request: FollowUpRequestDto) = error("unused")
            override suspend fun ocrSeedTag(request: OcrSeedTagRequestDto) = OcrSeedTagResponseDto()
            override suspend fun getDiagnosisHistory() = DiagnosisHistoryResponseDto()
            override suspend fun getReferenceAll() = ReferenceAllResponseDto()
            override suspend fun getExpertCases() = ExpertCasesResponseDto()
            override suspend fun submitExpertCase(request: ExpertSubmitRequestDto) = ExpertSubmitResponseDto("", ExpertCaseDto(id = "", crop = ""))
            override suspend fun submitExpertVerdict(request: ExpertVerdictRequestDto) = ExpertVerdictResponseDto("", ExpertCaseDto(id = "", crop = ""))
            override suspend fun getMandiLatest() = MandiLatestResponseDto()
            override suspend fun getMandiLocations() = MandiLocationsResponseDto()
            override suspend fun getNearbyMarkets(lat: Double?, lng: Double?, district: String?, taluk: String?, village: String?, radiusKm: Int, refresh: Boolean) = NearbyMarketsResponseDto()
            override suspend fun getMarketTrends(marketId: String, days: String?, startDate: String?, endDate: String?) = MarketTrendsResponseDto()
            override suspend fun getLatestAppRelease(url: String, currentVersionCode: Int, currentVersionName: String, deviceSdk: Int, refresh: Boolean) = AppReleaseCheckResponseDto()
            override suspend fun registerNotificationToken(request: NotificationRegisterRequestDto) = NotificationRegisterResponseDto()
            override suspend fun deleteNotificationToken(token: String?) = NotificationOptOutResponseDto()
            override suspend fun listAlerts(district: String, type: String?, limit: Int, refresh: Boolean): AlertsListResponseDto {
                hitDistrict = district
                if (shouldFail) throw ConnectException("Failed to connect to /127.0.0.1:3001")
                return AlertsListResponseDto(
                    alerts = listOf(
                        AlertItemDto(
                            id = "w_1",
                            district = district,
                            type = "weather",
                            titleEn = "Heavy rain",
                            bodyEn = "25mm forecast",
                            source = "Open-Meteo Forecast API",
                            freshness = "live",
                            actionType = "weather"
                        )
                    ),
                    total = 1,
                    unreadCount = 1
                )
            }
            override suspend fun refreshAlerts(request: AlertRefreshRequestDto) = listAlerts(request.district, null, 50, true)
            override suspend fun markAlertRead(alertId: String) = AlertReadResponseDto("READ", alertId)
            override suspend fun markAllAlertsRead(request: AlertReadAllRequestDto) = AlertReadResponseDto("READ_ALL", markedCount = 0)
            override suspend fun getAlertPreferences(district: String) = AlertPreferencesDto(district = district)
            override suspend fun updateAlertPreferences(request: AlertPreferencesDto) = request
            override suspend fun registerAlertNotificationToken(request: AlertTokenRegisterRequestDto) = NotificationRegisterResponseDto()
            override suspend fun deleteAlertNotificationToken(token: String?) = NotificationOptOutResponseDto()
        }

        val repo = FarmRepository(injectedApi = fakeApi)
        repo.refreshAlerts(district = "Davanagere", forceRefresh = false)
        delay(150)
        assertEquals("Davanagere", hitDistrict)
        assertEquals(1, repo.alerts.value.size)
        assertEquals("Open-Meteo Forecast API", repo.alerts.value[0].source)

        shouldFail = true
        repo.refreshAlerts(district = "Davanagere", forceRefresh = false)
        delay(150)
        assertTrue(repo.alertsError.value?.isNotBlank() == true)
    }
}
