package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.DiagnosisUiState
import com.example.data.FarmRepository
import com.example.data.local.AppDatabase
import com.example.data.local.PendingScanEntity
import com.example.data.local.QueuedImageRef
import com.example.data.local.SyncStatus
import com.example.data.network.AlertPreferencesDto
import com.example.data.network.AlertReadAllRequestDto
import com.example.data.network.AlertReadResponseDto
import com.example.data.network.AlertRefreshRequestDto
import com.example.data.network.AlertTokenRegisterRequestDto
import com.example.data.network.AlertsListResponseDto
import com.example.data.network.ApiService
import com.example.data.network.AppReleaseCheckResponseDto
import com.example.data.network.DiagnoseRequestDto
import com.example.data.network.DiagnosisDetailDto
import com.example.data.network.DiagnosisHistoryResponseDto
import com.example.data.network.DiagnosisResponseDto
import com.example.data.network.EconomicsDto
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
import com.example.data.network.VarietyGuessDto
import com.example.data.sync.SyncQueueGovernance
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException

private class FakeApiService(
    var nextDiagnosis: DiagnosisResponseDto? = null,
    var shouldFail: Boolean = false
) : ApiService {
    var diagnoseCalls = 0
    var followUpCalls = 0

    override suspend fun diagnose(idempotencyKey: String, request: DiagnoseRequestDto): DiagnosisResponseDto {
        diagnoseCalls++
        if (shouldFail) throw IOException("Simulated offline")
        return nextDiagnosis ?: DiagnosisResponseDto(
            diagnosisId = "diag-test-1",
            diagnosticStatus = "AI_DIAGNOSIS_COMPLETED",
            isPlant = true,
            crop = request.crop,
            varietyGuess = VarietyGuessDto(request.variety ?: "Unknown", 0.7, "Reported"),
            modelConfidence = 0.84,
            calibratedProbability = null,
            calibrationStatus = "UNCALIBRATED",
            diagnosis = DiagnosisDetailDto(nameEn = "Early Blight", pathogen = "Alternaria solani", confidence = 0.84),
            economics = EconomicsDto(status = "UNAVAILABLE", statusReason = "Test fixture missing price")
        )
    }

    override suspend fun diagnoseFollowUp(idempotencyKey: String, request: FollowUpRequestDto): FollowUpResponseDto {
        followUpCalls++
        val base = diagnose(idempotencyKey, DiagnoseRequestDto(request.images, "paddy"))
        return FollowUpResponseDto(
            followUpId = "fu-1",
            priorDiagnosisId = request.priorDiagnosisId,
            diagnosticStatus = base.diagnosticStatus,
            comparisonStatus = "IMPROVED",
            independentAssessment = base,
            visualChangeSummaryEn = "Lesion expansion stabilized compared to prior capture."
        )
    }

    override suspend fun ocrSeedTag(request: OcrSeedTagRequestDto) = OcrSeedTagResponseDto(ocrStatus = "UNAVAILABLE")
    override suspend fun getDiagnosisHistory() = DiagnosisHistoryResponseDto()
    override suspend fun getReferenceAll() = ReferenceAllResponseDto()
    override suspend fun getExpertCases() = ExpertCasesResponseDto()
    override suspend fun submitExpertCase(request: ExpertSubmitRequestDto) =
        ExpertSubmitResponseDto("ENQUEUED", ExpertCaseDto(id = "CASE-1", crop = request.crop))
    override suspend fun submitExpertVerdict(request: ExpertVerdictRequestDto) =
        ExpertVerdictResponseDto("VERIFIED", ExpertCaseDto(id = request.caseId, crop = "paddy", status = "verified"))

    override suspend fun getMandiLatest() = MandiLatestResponseDto()
    override suspend fun getMandiLocations() = MandiLocationsResponseDto()
    override suspend fun getNearbyMarkets(
        lat: Double?,
        lng: Double?,
        district: String?,
        taluk: String?,
        village: String?,
        radiusKm: Int,
        refresh: Boolean
    ) = NearbyMarketsResponseDto()
    override suspend fun getMarketTrends(
        marketId: String,
        days: String?,
        startDate: String?,
        endDate: String?
    ) = MarketTrendsResponseDto()
    override suspend fun getLatestAppRelease(
        url: String,
        currentVersionCode: Int,
        currentVersionName: String,
        deviceSdk: Int,
        refresh: Boolean
    ) = AppReleaseCheckResponseDto()
    override suspend fun registerNotificationToken(request: NotificationRegisterRequestDto) =
        NotificationRegisterResponseDto(status = "REGISTERED", topic = "app_releases", optedIn = request.optedIn)
    override suspend fun deleteNotificationToken(token: String?) =
        NotificationOptOutResponseDto(status = "OPTED_OUT", deletedCount = 0)

    override suspend fun listAlerts(district: String, type: String?, limit: Int, refresh: Boolean) =
        AlertsListResponseDto()
    override suspend fun refreshAlerts(request: AlertRefreshRequestDto) = AlertsListResponseDto()
    override suspend fun markAlertRead(alertId: String) = AlertReadResponseDto(status = "READ", alertId = alertId)
    override suspend fun markAllAlertsRead(request: AlertReadAllRequestDto) =
        AlertReadResponseDto(status = "READ_ALL", markedCount = request.alertIds.size)
    override suspend fun getAlertPreferences(district: String) = AlertPreferencesDto(district = district)
    override suspend fun updateAlertPreferences(request: AlertPreferencesDto) = request
    override suspend fun registerAlertNotificationToken(request: AlertTokenRegisterRequestDto) =
        NotificationRegisterResponseDto(status = "REGISTERED", topic = "farm_alerts", optedIn = request.optedIn)
    override suspend fun deleteAlertNotificationToken(token: String?) =
        NotificationOptOutResponseDto(status = "OPTED_OUT", deletedCount = 0)
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DiagnosisPipelineRobolectricTest {

    private lateinit var context: Context
    private lateinit var db: AppDatabase

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `moshi parses NOT_A_PLANT and uncalibrated confidence with UNAVAILABLE economics`() {
        val json = """
            {
              "diagnosisId": "diag-nap-1",
              "diagnosticStatus": "NOT_A_PLANT",
              "isPlant": false,
              "nonPlantReason": "Photograph shows a table surface.",
              "crop": "unknown",
              "modelConfidence": 0.0,
              "calibratedProbability": null,
              "calibrationStatus": "UNCALIBRATED",
              "economics": {
                "status": "UNAVAILABLE",
                "statusReason": "Not applicable to non-plant input"
              }
            }
        """.trimIndent()
        val adapter = RetrofitClient.moshi.adapter(DiagnosisResponseDto::class.java)
        val parsed = adapter.fromJson(json)
        assertNotNull(parsed)
        assertEquals("NOT_A_PLANT", parsed!!.diagnosticStatus)
        assertFalse(parsed.isPlant)
        assertNull(parsed.calibratedProbability)
        assertEquals("UNCALIBRATED", parsed.calibrationStatus)
        assertEquals("UNAVAILABLE", parsed.economics?.status)
    }

    @Test
    fun `release endpoint validation rejects plain http while debug permits local emulator`() {
        val httpsUrl = RetrofitClient.validateEndpointUrl("https://api.treeoflife-e1838.web.app", isDebug = false)
        assertEquals("https://api.treeoflife-e1838.web.app/", httpsUrl)

        val debugLocal = RetrofitClient.validateEndpointUrl("http://10.0.2.2:3001", isDebug = true)
        assertEquals("http://10.0.2.2:3001/", debugLocal)

        assertThrows(IllegalStateException::class.java) {
            RetrofitClient.validateEndpointUrl("http://10.0.2.2:3001", isDebug = false)
        }
    }

    @Test
    fun `sync queue requires consent, pauses scans older than 24h, and deletes temp blobs upon sync`() = runTest {
        val tempFile = File(context.cacheDir, "test_leaf_upload.jpg").apply { writeBytes(byteArrayOf(1, 2, 3, 4)) }
        assertTrue(tempFile.exists())

        val dao = db.diagnosisDao()
        val now = 1_700_000_000_000L

        // 1. Stale item (> 24h) without confirmation must pause
        val staleItem = PendingScanEntity(
            id = "pend-stale",
            idempotencyKey = "idem-stale",
            crop = "tomato",
            variety = "Arka Rakshak",
            varietySource = "registry",
            district = "Haveri",
            acres = 2.0,
            farmerReportedSymptoms = null,
            growthStage = null,
            followUpOfId = null,
            treatmentAppliedNote = null,
            daysSinceLastScan = null,
            localImagePathsJson = SyncQueueGovernance.encodeImageRefs(
                listOf(QueuedImageRef("upper", tempFile.absolutePath, 4L))
            ),
            consentGiven = true,
            userConfirmedStale = false,
            status = SyncStatus.PENDING_SYNC,
            queuedAtMillis = now - (25L * 3600L * 1000L),
            expiresAtMillis = now + SyncQueueGovernance.TTL_MS
        )
        dao.upsertPendingScan(staleItem)

        val api = FakeApiService()
        val firstPass = SyncQueueGovernance.processPendingQueue(dao, api, now)
        assertEquals(0, firstPass.synced)
        assertEquals(1, firstPass.pausedStale)
        assertTrue("Blob should remain while paused for stale confirmation", tempFile.exists())

        // 2. Confirm stale item -> syncs cleanly and deletes temp blob immediately
        dao.upsertPendingScan(staleItem.copy(userConfirmedStale = true))
        val secondPass = SyncQueueGovernance.processPendingQueue(dao, api, now)
        assertEquals(1, secondPass.synced)
        assertEquals(1, api.diagnoseCalls)
        assertFalse("Temp photo blob must be deleted immediately after sync", tempFile.exists())

        val cached = dao.getHistoryOnce()
        assertEquals(1, cached.size)
        assertEquals("diag-test-1", cached.first().diagnosisId)
    }

    @Test
    fun `repository rejects offline queueing without explicit consent and surfaces InsufficientEvidence on 0 captures`() = runTest {
        val tempFile = File(context.cacheDir, "repo_leaf.jpg").apply { writeBytes(byteArrayOf(9, 8, 7)) }
        val repo = FarmRepository(context = context, injectedApi = FakeApiService(), injectedDatabase = db)

        repo.setCapturedAngle("upper", tempFile.absolutePath, 3L)
        val noConsent = repo.queuePendingScan(consentGiven = false)
        assertTrue("Offline queue must fail closed without explicit consent", noConsent.isFailure)

        val withConsent = repo.queuePendingScan(consentGiven = true, acres = 2.5)
        assertTrue(withConsent.isSuccess)
        assertTrue(repo.capturedPhotos.value.isEmpty())

        // Running diagnosis with 0 photos must surface InsufficientEvidence instead of Rice Blast 94%
        repo.runDiagnosis()
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
            kotlinx.coroutines.withTimeout(3000) {
                while (repo.diagnosisUiState.value !is DiagnosisUiState.InsufficientEvidence) {
                    kotlinx.coroutines.delay(25)
                }
            }
        }
        assertTrue(repo.diagnosisUiState.value is DiagnosisUiState.InsufficientEvidence)

        // Cleanup test file
        if (tempFile.exists()) tempFile.delete()
    }
}
