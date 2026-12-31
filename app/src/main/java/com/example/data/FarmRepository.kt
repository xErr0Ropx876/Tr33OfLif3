package com.example.data

import android.content.Context
import com.example.BuildConfig
import com.example.data.local.AppDatabase
import com.example.data.local.CachedDiagnosisEntity
import com.example.data.local.PendingScanEntity
import com.example.data.local.QueuedImageRef
import com.example.data.local.SyncStatus
import com.example.data.network.AlertPreferencesDto
import com.example.data.network.AlertReadAllRequestDto
import com.example.data.network.AlertRefreshRequestDto
import com.example.data.network.AlertTokenRegisterRequestDto
import com.example.data.network.ApiService
import com.example.data.network.DiagnoseRequestDto
import com.example.data.network.DiagnosisResponseDto
import com.example.data.network.ExpertCaseDto
import com.example.data.network.ExpertDiagnosisBriefDto
import com.example.data.network.ExpertSubmitRequestDto
import com.example.data.network.ExpertVerdictRequestDto
import com.example.data.network.FollowUpRequestDto
import com.example.data.network.FollowUpResponseDto
import com.example.data.network.ImagePayloadDto
import com.example.data.network.MandiDistrictOptionDto
import com.example.data.network.MandiLatestItemDto
import com.example.data.network.MandiLatestResponseDto
import com.example.data.network.MarketTrendsResponseDto
import com.example.data.network.NearbyMarketsResponseDto
import com.example.data.network.NotificationRegisterRequestDto
import com.example.data.network.OcrSeedTagRequestDto
import com.example.data.network.OcrSeedTagResponseDto
import com.example.data.network.RetrofitClient
import com.example.data.network.SeedTagEvidenceDto
import com.example.data.network.VarietyCatalogDto
import com.example.data.notifications.AppReleaseMessagingService
import com.example.data.sync.AuthTokenProvider
import com.example.data.sync.SyncDiagnosesWorker
import com.example.data.sync.SyncQueueGovernance
import com.example.data.updates.ApkUpdateProgress
import com.example.data.updates.AppReleaseInfo
import com.example.data.updates.AppUpdateChecker
import com.example.data.updates.InAppApkUpdater
import com.example.data.updates.UpdateAvailabilityStatus
import com.example.data.updates.UpdateEvaluationResult
import com.google.firebase.messaging.FirebaseMessaging
import android.os.Build
import com.squareup.moshi.Types
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import retrofit2.HttpException
import java.io.File
import java.util.UUID

class FarmRepository(
    context: Context? = null,
    injectedApi: ApiService? = null,
    injectedDatabase: AppDatabase? = null,
    private val authProvider: AuthTokenProvider = AuthTokenProvider()
) {
    private val appContext: Context? = context?.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private var apiInitError: String? = null
    private val apiService: ApiService? by lazy {
        injectedApi ?: runCatching {
            RetrofitClient.createApiService(authProvider)
        }.onFailure { err ->
            apiInitError = RetrofitClient.describeNetworkFailure(err, BuildConfig.API_BASE_URL, BuildConfig.DEBUG)
        }.getOrNull()
    }

    private val database: AppDatabase? by lazy {
        injectedDatabase ?: appContext?.let { AppDatabase.getInstance(it) }
    }

    private val diagnosisAdapter = RetrofitClient.moshi.adapter(DiagnosisResponseDto::class.java)
    private val followUpListType = Types.newParameterizedType(List::class.java, FollowUpResponseDto::class.java)
    private val followUpListAdapter = RetrofitClient.moshi.adapter<List<FollowUpResponseDto>>(followUpListType)

    private val _isKannada = MutableStateFlow(false)
    val isKannada: StateFlow<Boolean> = _isKannada.asStateFlow()

    private val _isDarkMode = MutableStateFlow(false)
    val isDarkMode: StateFlow<Boolean> = _isDarkMode.asStateFlow()

    private val _isExpertMode = MutableStateFlow(false)
    val isExpertMode: StateFlow<Boolean> = _isExpertMode.asStateFlow()

    private val _signedInAccount = MutableStateFlow<String?>(authProvider.currentUserIdentifier())
    val signedInAccount: StateFlow<String?> = _signedInAccount.asStateFlow()

    // Capture pipeline state
    private val _capturedPhotos = MutableStateFlow<Map<String, CapturedAnglePhoto>>(emptyMap())
    val capturedPhotos: StateFlow<Map<String, CapturedAnglePhoto>> = _capturedPhotos.asStateFlow()

    private val _selectedCrop = MutableStateFlow("paddy")
    val selectedCrop: StateFlow<String> = _selectedCrop.asStateFlow()

    private val _selectedVariety = MutableStateFlow("BPT-5204 (Samba Mahsuri)")
    val selectedVariety: StateFlow<String> = _selectedVariety.asStateFlow()

    private val _varietySource = MutableStateFlow("registry")
    val varietySource: StateFlow<String> = _varietySource.asStateFlow()

    private val _seedTagEvidence = MutableStateFlow<SeedTagEvidenceDto?>(null)
    val seedTagEvidence: StateFlow<SeedTagEvidenceDto?> = _seedTagEvidence.asStateFlow()

    private val _farmerReportedSymptoms = MutableStateFlow("")
    val farmerReportedSymptoms: StateFlow<String> = _farmerReportedSymptoms.asStateFlow()

    private val _growthStage = MutableStateFlow("")
    val growthStage: StateFlow<String> = _growthStage.asStateFlow()

    private val _followUpPriorDiagnosisId = MutableStateFlow<String?>(null)
    val followUpPriorDiagnosisId: StateFlow<String?> = _followUpPriorDiagnosisId.asStateFlow()

    private val _followUpDaysSinceLastScan = MutableStateFlow(7)
    val followUpDaysSinceLastScan: StateFlow<Int> = _followUpDaysSinceLastScan.asStateFlow()

    private val _followUpTreatmentNote = MutableStateFlow("")
    val followUpTreatmentNote: StateFlow<String> = _followUpTreatmentNote.asStateFlow()

    private val _diagnosisUiState = MutableStateFlow<DiagnosisUiState>(DiagnosisUiState.Idle)
    val diagnosisUiState: StateFlow<DiagnosisUiState> = _diagnosisUiState.asStateFlow()

    private val _latestDiagnosis = MutableStateFlow<DiagnosisResponseDto?>(null)
    val latestDiagnosis: StateFlow<DiagnosisResponseDto?> = _latestDiagnosis.asStateFlow()

    private val _latestFollowUp = MutableStateFlow<FollowUpResponseDto?>(null)
    val latestFollowUp: StateFlow<FollowUpResponseDto?> = _latestFollowUp.asStateFlow()

    private val _traceLines = MutableStateFlow<List<String>>(emptyList())
    val traceLines: StateFlow<List<String>> = _traceLines.asStateFlow()

    private val _diagnosisHistory = MutableStateFlow<List<DiagnosisResponseDto>>(emptyList())
    val diagnosisHistory: StateFlow<List<DiagnosisResponseDto>> = _diagnosisHistory.asStateFlow()

    private val _pendingScans = MutableStateFlow<List<PendingScanEntity>>(emptyList())
    val pendingScans: StateFlow<List<PendingScanEntity>> = _pendingScans.asStateFlow()

    private val _varietiesCatalog = MutableStateFlow(DEFAULT_VARIETIES)
    val varietiesCatalog: StateFlow<List<VarietyCatalogDto>> = _varietiesCatalog.asStateFlow()

    private val _expertCases = MutableStateFlow<List<ExpertCaseDto>>(emptyList())
    val expertCases: StateFlow<List<ExpertCaseDto>> = _expertCases.asStateFlow()

    private val _expertQueueLoading = MutableStateFlow(false)
    val expertQueueLoading: StateFlow<Boolean> = _expertQueueLoading.asStateFlow()

    private val _expertQueueError = MutableStateFlow<String?>(null)
    val expertQueueError: StateFlow<String?> = _expertQueueError.asStateFlow()

    private val _mandiLocations = MutableStateFlow<List<MandiDistrictOptionDto>>(emptyList())
    val mandiLocations: StateFlow<List<MandiDistrictOptionDto>> = _mandiLocations.asStateFlow()

    private val _nearbyMarketsResponse = MutableStateFlow<NearbyMarketsResponseDto?>(null)
    val nearbyMarketsResponse: StateFlow<NearbyMarketsResponseDto?> = _nearbyMarketsResponse.asStateFlow()

    private val _nearbyLoading = MutableStateFlow(false)
    val nearbyLoading: StateFlow<Boolean> = _nearbyLoading.asStateFlow()

    private val _nearbyError = MutableStateFlow<String?>(null)
    val nearbyError: StateFlow<String?> = _nearbyError.asStateFlow()

    private val _selectedMarketTrends = MutableStateFlow<MarketTrendsResponseDto?>(null)
    val selectedMarketTrends: StateFlow<MarketTrendsResponseDto?> = _selectedMarketTrends.asStateFlow()

    private val _trendsLoading = MutableStateFlow(false)
    val trendsLoading: StateFlow<Boolean> = _trendsLoading.asStateFlow()

    private val _trendsError = MutableStateFlow<String?>(null)
    val trendsError: StateFlow<String?> = _trendsError.asStateFlow()

    private val releasePrefs = appContext?.getSharedPreferences(
        AppReleaseMessagingService.PREFS_NAME,
        Context.MODE_PRIVATE
    )

    private val _updateCheckState = MutableStateFlow<UpdateEvaluationResult?>(null)
    val updateCheckState: StateFlow<UpdateEvaluationResult?> = _updateCheckState.asStateFlow()

    private val _updateCheckLoading = MutableStateFlow(false)
    val updateCheckLoading: StateFlow<Boolean> = _updateCheckLoading.asStateFlow()

    private val _updateBannerDismissed = MutableStateFlow(false)
    val updateBannerDismissed: StateFlow<Boolean> = _updateBannerDismissed.asStateFlow()

    private val _apkUpdateProgress = MutableStateFlow<ApkUpdateProgress>(ApkUpdateProgress.Idle)
    val apkUpdateProgress: StateFlow<ApkUpdateProgress> = _apkUpdateProgress.asStateFlow()

    private val _releaseNotificationsOptIn = MutableStateFlow(
        releasePrefs?.getBoolean(AppReleaseMessagingService.KEY_OPT_IN, false) ?: false
    )
    val releaseNotificationsOptIn: StateFlow<Boolean> = _releaseNotificationsOptIn.asStateFlow()

    private val _releaseNotificationStatus = MutableStateFlow<String?>(null)
    val releaseNotificationStatus: StateFlow<String?> = _releaseNotificationStatus.asStateFlow()

    private var activeDiagnosisJob: Job? = null
    private var lastIdempotencyKey: String? = null

    init {
        observeLocalDatabase()
        startMandiPricePolling()
    }

    private fun startMandiPricePolling() {
        scope.launch {
            while (true) {
                try {
                    fetchLiveMandiPrices()
                } catch (e: Exception) {
                    if (e is CancellationException) throw e
                }
                kotlinx.coroutines.delay(10000)
            }
        }
    }

    suspend fun fetchLiveMandiPrices() {
        val service = apiService ?: return
        try {
            val response = service.getMandiLatest()
            val items = response.latest?.values ?: return
            if (items.isNotEmpty()) {
                val mapped = items.map { dto ->
                    val enName = dto.commodity ?: "Commodity"
                    val knName = when (dto.commodityId?.lowercase()) {
                        "paddy" -> "ಭತ್ತ"
                        "maize" -> "ಮೆಕ್ಕೆಜೋಳ"
                        "cotton" -> "ಹತ್ತಿ"
                        "chilli" -> "ಬ್ಯಾಡಗಿ ಮೆಣಸಿನಕಾಯಿ"
                        "ragi" -> "ರಾಗಿ"
                        "tur" -> "ತೊಗರಿ"
                        else -> enName
                    }
                    val priceInt = dto.modalPrice?.toInt() ?: 0
                    val deltaVal = dto.delta?.toInt() ?: 0
                    val changeStr = if (deltaVal > 0) "+₹$deltaVal ↑" else if (deltaVal < 0) "-₹${kotlin.math.abs(deltaVal)} ↓" else "No change →"
                    MandiPrice(
                        cropNameEn = if (!dto.variety.isNullOrBlank() && dto.variety != "FAQ") "$enName (${dto.variety})" else enName,
                        cropNameKn = if (!dto.variety.isNullOrBlank() && dto.variety != "FAQ") "$knName (${dto.variety})" else knName,
                        variety = dto.variety ?: "FAQ",
                        market = dto.marketName ?: "APMC",
                        price = priceInt,
                        unit = "qtl",
                        change = changeStr,
                        isPositive = deltaVal >= 0
                    )
                }
                _mandiPrices.value = mapped
            }
        } catch (_: Exception) {
            // Keep current prices if server unreachable
        }
    }

    fun fetchMandiLocations() {
        val service = apiService ?: return
        scope.launch {
            runCatching { service.getMandiLocations() }
                .onSuccess { res -> _mandiLocations.value = res.districts }
        }
    }

    fun fetchNearbyMarkets(
        lat: Double? = null,
        lng: Double? = null,
        district: String? = null,
        taluk: String? = null,
        village: String? = null,
        radiusKm: Int = 75,
        refresh: Boolean = false
    ) {
        val service = apiService ?: run {
            _nearbyError.value = "API client unavailable. Check network settings."
            return
        }
        scope.launch {
            _nearbyLoading.value = true
            _nearbyError.value = null
            runCatching {
                service.getNearbyMarkets(
                    lat = lat,
                    lng = lng,
                    district = district,
                    taluk = taluk,
                    village = village,
                    radiusKm = radiusKm,
                    refresh = refresh
                )
            }.onSuccess { res ->
                _nearbyMarketsResponse.value = res
            }.onFailure { err ->
                _nearbyError.value = err.message ?: "Could not load nearby APMC markets."
            }
            _nearbyLoading.value = false
        }
    }

    fun fetchMarketTrends(marketId: String, days: String = "all") {
        val service = apiService ?: run {
            _trendsError.value = "API client unavailable."
            return
        }
        scope.launch {
            _trendsLoading.value = true
            _trendsError.value = null
            runCatching {
                service.getMarketTrends(marketId = marketId, days = days)
            }.onSuccess { res ->
                _selectedMarketTrends.value = res
            }.onFailure { err ->
                _trendsError.value = err.message ?: "Could not load crop trends for this market."
            }
            _trendsLoading.value = false
        }
    }

    private fun observeLocalDatabase() {
        val dao = database?.diagnosisDao() ?: return
        scope.launch {
            dao.observeHistory().collectLatest { entities ->
                val mapped = entities.mapNotNull { entity ->
                    runCatching {
                        val dto = diagnosisAdapter.fromJson(entity.summaryJson)
                        val fu = runCatching { followUpListAdapter.fromJson(entity.followUpsJson) }.getOrNull().orEmpty()
                        dto?.copy(followUps = fu)
                    }.getOrNull()
                }
                _diagnosisHistory.value = mapped
                if (_latestDiagnosis.value == null && mapped.isNotEmpty()) {
                    _latestDiagnosis.value = mapped.first()
                }
            }
        }
        scope.launch {
            dao.observePendingScans().collectLatest { list ->
                _pendingScans.value = list
            }
        }
    }

    // Legacy / shared domain state preserved cleanly
    private val _activities = MutableStateFlow(
        listOf(
            CropActivity(
                id = "1",
                nameEn = "Rice (IR64 / BPT-5204)",
                nameKn = "ಭತ್ತ (IR64 / BPT-5204)",
                type = ActivityType.CROP,
                varietyEn = "BPT-5204 (Samba Mahsuri)",
                varietyKn = "ಸಾಂಬಾ ಮಸೂರಿ",
                area = "2 acres · Kharif 2025",
                sowMonth = "June 2025",
                harvestMonth = "Nov 2025",
                statusAlert = "Active monitoring",
                monthlyEstimate = 15000,
                isAlertUrgent = false
            ),
            CropActivity(
                id = "2",
                nameEn = "Sugarcane",
                nameKn = "ಕಬ್ಬು",
                type = ActivityType.CROP,
                varietyEn = "Co 86032",
                varietyKn = "ಕೋ 86032",
                area = "1 acre · Annual rotation",
                sowMonth = "Feb 2025",
                harvestMonth = "Jan 2026",
                statusAlert = "Jaggery mill processing contracted",
                monthlyEstimate = 22000,
                isAlertUrgent = false
            ),
            CropActivity(
                id = "3",
                nameEn = "Buffaloes",
                nameKn = "ಎಮ್ಮೆಗಳು",
                type = ActivityType.LIVESTOCK,
                varietyEn = "2 animals (Murrah cross)",
                varietyKn = "ಮುರ್ರಾ ತಳಿ (2)",
                area = "Daily dairy route",
                sowMonth = "Year-round",
                harvestMonth = "Ongoing",
                statusAlert = "Milk income: ₹4,800/mo",
                monthlyEstimate = 4800,
                isAlertUrgent = false
            )
        )
    )
    val activities: StateFlow<List<CropActivity>> = _activities.asStateFlow()

    // Source-backed alerts (starts empty — never seeds fake rain/price/disease alerts!)
    private val _alerts = MutableStateFlow<List<FarmAlert>>(emptyList())
    val alerts: StateFlow<List<FarmAlert>> = _alerts.asStateFlow()

    private val _alertsLoading = MutableStateFlow(false)
    val alertsLoading: StateFlow<Boolean> = _alertsLoading.asStateFlow()

    private val _alertsError = MutableStateFlow<String?>(null)
    val alertsError: StateFlow<String?> = _alertsError.asStateFlow()

    private val _alertsSourceStatuses = MutableStateFlow<List<AlertSourceStatusItem>>(emptyList())
    val alertsSourceStatuses: StateFlow<List<AlertSourceStatusItem>> = _alertsSourceStatuses.asStateFlow()

    private val _alertPreferences = MutableStateFlow(AlertPreferencesModel())
    val alertPreferences: StateFlow<AlertPreferencesModel> = _alertPreferences.asStateFlow()

    private val _alertPushStatus = MutableStateFlow<String?>(null)
    val alertPushStatus: StateFlow<String?> = _alertPushStatus.asStateFlow()

    private val _mandiPrices = MutableStateFlow(
        listOf(
            MandiPrice("Rice (IR64)", "ಭತ್ತ - IR64", "Common", "Haveri APMC", 2180, "qtl", "+₹40 ↑", true),
            MandiPrice("Sona Masuri", "ಸೋನಾ ಮಸೂರಿ", "Medium slender", "Davangere APMC", 2250, "qtl", "-₹15 ↓", false),
            MandiPrice("Sugarcane", "ಕಬ್ಬು", "Co 86032", "Mudhol", 3100, "ton", "+₹50 ↑", true),
            MandiPrice("Maize", "ಮೆಕ್ಕೆಜೋಳ", "Hybrid", "Haveri APMC", 2090, "qtl", "No change →", true),
            MandiPrice("Groundnut", "ಕಡಲೆಕಾಯಿ", "TMV-2", "Davangere APMC", 5400, "qtl", "+₹120 ↑", true)
        )
    )
    val mandiPrices: StateFlow<List<MandiPrice>> = _mandiPrices.asStateFlow()

    private val _buyers = MutableStateFlow(
        listOf(
            BuyerRecord("Haveri APMC Direct", "7 days", "RELIABLE", "ವಿಶ್ವಾಸಾರ್ಹ", "4.2 / 5.0"),
            BuyerRecord("Shree Traders (local)", "21 days", "MODERATE", "ಮಧ್ಯಮ", "3.2 / 5.0"),
            BuyerRecord("Mudhol Sugar Mill", "8 months", "LONG DELAY", "ತೀವ್ರ ವಿಳಂಬ", "1.8 / 5.0 (DELAY)", isSevereDelay = true),
            BuyerRecord("eNAM Online (Direct DBT)", "15 days", "RELIABLE", "ನೇರ ಪಾವತಿ", "4.9 / 5.0")
        )
    )
    val buyers: StateFlow<List<BuyerRecord>> = _buyers.asStateFlow()

    private val _triageCases = MutableStateFlow<List<TriageCase>>(emptyList())
    val triageCases: StateFlow<List<TriageCase>> = _triageCases.asStateFlow()

    fun toggleLanguage() = _isKannada.update { !it }
    fun toggleDarkMode() = _isDarkMode.update { !it }
    fun toggleRole() = _isExpertMode.update { !it }
    fun markAlertRead(id: String) {
        _alerts.update { list -> list.map { if (it.id == id) it.copy(isUnread = false) else it } }
        val api = apiService ?: return
        scope.launch {
            runCatching { api.markAlertRead(id) }
        }
    }

    fun markAllAlertsRead(district: String = "Haveri") {
        val ids = _alerts.value.map { it.id }
        _alerts.update { list -> list.map { it.copy(isUnread = false) } }
        val api = apiService ?: return
        scope.launch {
            runCatching { api.markAllAlertsRead(AlertReadAllRequestDto(district = district, alertIds = ids)) }
        }
    }

    fun refreshAlerts(district: String = "Haveri", forceRefresh: Boolean = false) {
        val api = apiService ?: run {
            _alertsError.value = apiInitError ?: RetrofitClient.describeNetworkFailure(
                IllegalStateException("Network client unavailable."),
                BuildConfig.API_BASE_URL,
                BuildConfig.DEBUG
            )
            return
        }
        scope.launch {
            _alertsLoading.value = true
            _alertsError.value = null
            runCatching {
                if (forceRefresh) {
                    api.refreshAlerts(AlertRefreshRequestDto(district = district))
                } else {
                    api.listAlerts(district = district, limit = 50, refresh = false)
                }
            }.onSuccess { res ->
                val mapped = res.alerts.map { dto ->
                    val cat = when (dto.type.lowercase()) {
                        "weather" -> AlertCategory.WEATHER
                        "price" -> AlertCategory.PRICE
                        "disease" -> AlertCategory.DISEASE
                        "cash" -> AlertCategory.CASH
                        "insurance" -> AlertCategory.INSURANCE
                        "follow_up" -> AlertCategory.FOLLOW_UP
                        else -> AlertCategory.WEATHER
                    }
                    val (actEn, actKn) = when (dto.actionType ?: dto.type) {
                        "weather" -> "IMD Radar" to "IMD ರೇಡಾರ್"
                        "market", "price" -> "Open Market" to "ಮಾರುಕಟ್ಟೆ ನೋಡಿ"
                        "scan", "disease", "follow_up" -> "Scan Crop" to "ಬೆಳೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ"
                        "plan", "cash" -> "Open Plan" to "ಯೋಜನೆ ತೆರೆಯಿರಿ"
                        else -> "Mark Read" to "ಓದಲಾಗಿದೆ"
                    }
                    val windowText = if (!dto.timeWindowStart.isNullOrBlank() || !dto.timeWindowEnd.isNullOrBlank()) {
                        "${dto.timeWindowStart?.take(10) ?: ""} → ${dto.timeWindowEnd?.take(10) ?: ""}".trim()
                    } else null
                    FarmAlert(
                        id = dto.id,
                        category = cat,
                        severity = dto.severity,
                        titleEn = dto.titleEn,
                        titleKn = dto.titleKn.ifBlank { dto.titleEn },
                        descriptionEn = dto.bodyEn,
                        descriptionKn = dto.bodyKn.ifBlank { dto.bodyEn },
                        timestamp = (dto.updatedAt ?: dto.createdAt).take(16).replace("T", " "),
                        actionTextEn = actEn,
                        actionTextKn = actKn,
                        isUnread = !dto.isRead,
                        source = dto.source ?: "",
                        sourceType = dto.sourceType ?: "",
                        freshness = dto.freshness ?: "unavailable",
                        affectedArea = dto.affectedArea,
                        timeWindow = windowText,
                        expiresAt = dto.expiresAt,
                        actionType = dto.actionType ?: "none",
                        actionTarget = dto.actionTarget
                    )
                }
                _alerts.value = mapped
                _alertsSourceStatuses.value = res.sourceStatus.entries.map { (k, v) ->
                    AlertSourceStatusItem(
                        key = k,
                        status = v.status,
                        source = v.source,
                        freshness = v.freshness,
                        updatedAt = v.updatedAt,
                        message = v.message
                    )
                }
            }.onFailure { err ->
                _alertsError.value = RetrofitClient.describeNetworkFailure(
                    err,
                    BuildConfig.API_BASE_URL,
                    BuildConfig.DEBUG
                )
            }.also {
                _alertsLoading.value = false
            }
        }
    }

    fun loadAlertPreferences(district: String = "Haveri") {
        val api = apiService ?: return
        scope.launch {
            runCatching { api.getAlertPreferences(district) }.onSuccess { dto ->
                val model = AlertPreferencesModel(
                    weather = dto.weather,
                    price = dto.price,
                    disease = dto.disease,
                    cash = dto.cash,
                    insurance = dto.insurance,
                    followUp = dto.follow_up,
                    pushEnabled = dto.pushEnabled,
                    quietHoursEnabled = dto.quietHoursEnabled,
                    quietHoursStart = dto.quietHoursStart,
                    quietHoursEnd = dto.quietHoursEnd,
                    severeWeatherBypassQuietHours = dto.severeWeatherBypassQuietHours,
                    district = dto.district
                )
                _alertPreferences.value = model
                releasePrefs?.edit()?.putBoolean(AppReleaseMessagingService.KEY_ALERT_PUSH_OPT_IN, model.pushEnabled)?.apply()
            }
        }
    }

    fun saveAlertPreferences(next: AlertPreferencesModel) {
        _alertPreferences.value = next
        releasePrefs?.edit()?.putBoolean(AppReleaseMessagingService.KEY_ALERT_PUSH_OPT_IN, next.pushEnabled)?.apply()
        appContext?.let { AppReleaseMessagingService.ensureAlertChannel(it) }
        val api = apiService ?: return
        scope.launch {
            runCatching {
                api.updateAlertPreferences(
                    AlertPreferencesDto(
                        weather = next.weather,
                        price = next.price,
                        disease = next.disease,
                        cash = next.cash,
                        insurance = next.insurance,
                        follow_up = next.followUp,
                        pushEnabled = next.pushEnabled,
                        quietHoursEnabled = next.quietHoursEnabled,
                        quietHoursStart = next.quietHoursStart,
                        quietHoursEnd = next.quietHoursEnd,
                        severeWeatherBypassQuietHours = next.severeWeatherBypassQuietHours,
                        district = next.district
                    )
                )
            }
            if (next.pushEnabled) {
                registerAlertPushToken(next.district)
            } else {
                val savedToken = releasePrefs?.getString(AppReleaseMessagingService.KEY_FCM_TOKEN, null)
                runCatching { api.deleteAlertNotificationToken(savedToken) }
                _alertPushStatus.value = "Alert push notifications off. In-app inbox remains active."
            }
        }
    }

    private fun registerAlertPushToken(district: String) {
        val api = apiService ?: return
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                releasePrefs?.edit()?.putString(AppReleaseMessagingService.KEY_FCM_TOKEN, token)?.apply()
                scope.launch {
                    runCatching {
                        api.registerAlertNotificationToken(
                            AlertTokenRegisterRequestDto(
                                token = token,
                                district = district,
                                optedIn = true,
                                platform = "android"
                            )
                        )
                    }.onSuccess {
                        _alertPushStatus.value = "Alert push enabled for $district (distinct from app updates)."
                    }.onFailure {
                        _alertPushStatus.value = "Saved locally; server token sync unavailable. In-app inbox still works."
                    }
                }
            }.addOnFailureListener {
                _alertPushStatus.value = "Push unavailable on this device. In-app alerts remain active."
            }
        }.onFailure {
            _alertPushStatus.value = "Push unavailable on this device. In-app alerts remain active."
        }
    }

    fun refreshAlertFcmTokenIfOptedIn(token: String) {
        val optedIn = releasePrefs?.getBoolean(AppReleaseMessagingService.KEY_ALERT_PUSH_OPT_IN, false) ?: false
        if (!optedIn) return
        val api = apiService ?: return
        scope.launch {
            runCatching {
                api.registerAlertNotificationToken(
                    AlertTokenRegisterRequestDto(
                        token = token,
                        district = _alertPreferences.value.district,
                        optedIn = true,
                        platform = "android"
                    )
                )
            }
        }
    }

    fun addActivity(activity: CropActivity) {
        _activities.update { listOf(activity) + it }
    }

    fun addRxExpenseToPlan(treatmentName: String, pricePerAcre: Double, acres: Double = 3.0) {
        val total = (pricePerAcre * acres).toInt().coerceAtLeast(1)
        addActivity(
            CropActivity(
                id = "rx_${System.currentTimeMillis()}",
                nameEn = "Rx: $treatmentName",
                nameKn = "ಚಿಕಿತ್ಸೆ: $treatmentName",
                type = ActivityType.CROP,
                varietyEn = "${_selectedCrop.value} (${_selectedVariety.value})",
                varietyKn = _selectedVariety.value,
                area = "$acres acres · Verified Rx",
                sowMonth = "Immediate",
                harvestMonth = "Season",
                statusAlert = "Treatment cost ₹$total",
                monthlyEstimate = -total,
                isAlertUrgent = true
            )
        )
    }

    fun reportBuyerDelay(buyerName: String) {
        _buyers.update { list ->
            list.map {
                if (it.name == buyerName) it.copy(avgDelay = "${it.avgDelay} (Reported)") else it
            }
        }
    }

    fun setCapturedAngle(angle: String, filePath: String, sizeBytes: Long) {
        _capturedPhotos.update { current ->
            val prev = current[angle]
            if (prev != null && prev.localFilePath != filePath) {
                ImageCompressor.deletePrivateScanFiles(listOf(prev.localFilePath))
            }
            current + (angle to CapturedAnglePhoto(angle, filePath, sizeBytes))
        }
    }

    fun clearCapturedAngle(angle: String) {
        _capturedPhotos.update { current ->
            val prev = current[angle]
            if (prev != null) {
                ImageCompressor.deletePrivateScanFiles(listOf(prev.localFilePath))
            }
            current - angle
        }
    }

    fun clearAllCapturedPhotos(deleteFiles: Boolean = true) {
        val paths = _capturedPhotos.value.values.map { it.localFilePath }
        if (deleteFiles) ImageCompressor.deletePrivateScanFiles(paths)
        _capturedPhotos.value = emptyMap()
    }

    fun setCropAndVariety(crop: String, variety: String, source: String) {
        _selectedCrop.value = crop
        _selectedVariety.value = variety
        _varietySource.value = source
    }

    fun setFarmerReportedSymptoms(symptoms: String) {
        _farmerReportedSymptoms.value = symptoms
    }

    fun setGrowthStage(stage: String) {
        _growthStage.value = stage
    }

    fun setFollowUpContext(priorId: String?, daysSinceLast: Int, treatmentNote: String) {
        _followUpPriorDiagnosisId.value = priorId
        _followUpDaysSinceLastScan.value = daysSinceLast
        _followUpTreatmentNote.value = treatmentNote
    }

    fun startFollowUpScan(prior: DiagnosisResponseDto) {
        clearAllCapturedPhotos(deleteFiles = true)
        _selectedCrop.value = prior.crop
        _selectedVariety.value = prior.varietyGuess?.name ?: "Unknown"
        _varietySource.value = "registry"
        _followUpPriorDiagnosisId.value = prior.diagnosisId
        _followUpDaysSinceLastScan.value = 7
        _followUpTreatmentNote.value = ""
        _diagnosisUiState.value = DiagnosisUiState.Idle
    }

    fun selectHistoryDiagnosis(diagnosis: DiagnosisResponseDto) {
        _latestDiagnosis.value = diagnosis
        _latestFollowUp.value = diagnosis.followUps.lastOrNull()
        _diagnosisUiState.value = DiagnosisUiState.Success(diagnosis, diagnosis.followUps.lastOrNull())
    }

    fun refreshReferenceCatalog() {
        val api = apiService ?: return
        scope.launch {
            runCatching { api.getReferenceAll() }.onSuccess { ref ->
                if (ref.varieties.isNotEmpty()) {
                    _varietiesCatalog.value = ref.varieties
                }
            }
        }
    }

    suspend fun runSeedTagOcr(localFilePath: String): Result<OcrSeedTagResponseDto> {
        val api = apiService ?: return Result.failure(IllegalStateException("Network client unavailable"))
        return runCatching {
            val base64 = ImageCompressor.fileToBase64(localFilePath)
            val res = api.ocrSeedTag(
                OcrSeedTagRequestDto(
                    ImagePayloadDto(
                        angle = "seed_tag",
                        mimeType = "image/jpeg",
                        dataBase64 = base64,
                        sizeBytes = File(localFilePath).length()
                    )
                )
            )
            if (res.ocrStatus == "PARSED" && !res.varietyName.isNullOrBlank()) {
                _selectedVariety.value = res.varietyName
                _varietySource.value = "ocr"
                _seedTagEvidence.value = SeedTagEvidenceDto(
                    varietyName = res.varietyName,
                    lotNo = res.lotNo,
                    certification = res.certification,
                    confidence = res.certificationConfidence,
                    source = "ocr_packet"
                )
            }
            res
        }
    }

    fun runDiagnosis(acres: Double = 3.0) {
        activeDiagnosisJob?.cancel()
        lastIdempotencyKey = UUID.randomUUID().toString()
        val idempotencyKey = lastIdempotencyKey!!

        activeDiagnosisJob = scope.launch {
            _traceLines.value = emptyList()
            val photos = listOf("upper", "canopy", "underside").mapNotNull { _capturedPhotos.value[it] }
            if (photos.isEmpty()) {
                _diagnosisUiState.value = DiagnosisUiState.InsufficientEvidence(
                    listOf("Capture or select at least 1 leaf photo before running diagnosis.")
                )
                return@launch
            }

            if (!BuildConfig.DEBUG && authProvider.getBearerToken() == null) {
                _diagnosisUiState.value = DiagnosisUiState.Error(
                    "Please sign in with Google before submitting a diagnosis.",
                    canQueueOffline = true
                )
                return@launch
            }

            val api = apiService
            if (api == null) {
                _diagnosisUiState.value = DiagnosisUiState.Error(
                    "API client unavailable. Check network configuration.",
                    canQueueOffline = true
                )
                return@launch
            }

            try {
                appendTrace("[STAGE 1] Validating ${photos.size} private leaf capture(s)...")
                _diagnosisUiState.value = DiagnosisUiState.Validating("Validating ${photos.size} compressed captures...")

                val payloads = photos.mapIndexed { idx, p ->
                    _diagnosisUiState.value = DiagnosisUiState.Uploading(((idx + 1) * 80) / photos.size)
                    ImagePayloadDto(
                        angle = p.angle,
                        mimeType = "image/jpeg",
                        dataBase64 = ImageCompressor.fileToBase64(p.localFilePath),
                        sizeBytes = p.sizeBytes
                    )
                }

                _diagnosisUiState.value = DiagnosisUiState.Analyzing
                appendTrace("[STAGE 2] Running multimodal Gemini crop & pathology analysis...")

                val priorId = _followUpPriorDiagnosisId.value
                if (!priorId.isNullOrBlank()) {
                    val fu = api.diagnoseFollowUp(
                        idempotencyKey = idempotencyKey,
                        request = FollowUpRequestDto(
                            priorDiagnosisId = priorId,
                            images = payloads,
                            farmerReportedSymptoms = _farmerReportedSymptoms.value.ifBlank { null },
                            growthStage = _growthStage.value.ifBlank { null },
                            daysSinceLastScan = _followUpDaysSinceLastScan.value,
                            treatmentAppliedNote = _followUpTreatmentNote.value.ifBlank { null }
                        )
                    )
                    _latestFollowUp.value = fu
                    _latestDiagnosis.value = fu.independentAssessment
                    appendFollowUpToCache(priorId, fu)
                    appendTrace("[DONE] Follow-up recorded (${fu.comparisonStatus}).")
                    _diagnosisUiState.value = DiagnosisUiState.Success(fu.independentAssessment, fu)
                } else {
                    val res = api.diagnose(
                        idempotencyKey = idempotencyKey,
                        request = DiagnoseRequestDto(
                            images = payloads,
                            crop = _selectedCrop.value,
                            variety = _selectedVariety.value,
                            varietySource = _varietySource.value,
                            seedTagData = _seedTagEvidence.value,
                            district = "Haveri",
                            growthStage = _growthStage.value.ifBlank { null },
                            farmerReportedSymptoms = _farmerReportedSymptoms.value.ifBlank { null },
                            acres = acres
                        )
                    )
                    _latestFollowUp.value = null
                    _latestDiagnosis.value = res
                    saveDiagnosisToCache(res)
                    appendTrace("[DONE] Status: ${res.diagnosticStatus} | Model: ${res.trace?.model ?: "gemini"}")

                    when (res.diagnosticStatus) {
                        "NOT_A_PLANT" -> _diagnosisUiState.value = DiagnosisUiState.NotAPlant(res)
                        "INSUFFICIENT_EVIDENCE" -> _diagnosisUiState.value =
                            DiagnosisUiState.InsufficientEvidence(res.limitations, res)
                        "AI_DIAGNOSIS_UNAVAILABLE", "RULE_BASED_GUIDANCE" ->
                            _diagnosisUiState.value = DiagnosisUiState.AiUnavailable(
                                res.limitations.firstOrNull() ?: "AI diagnosis unavailable.",
                                ruleGuidanceResult = if (res.diagnosticStatus == "RULE_BASED_GUIDANCE") res else null
                            )
                        else -> _diagnosisUiState.value = DiagnosisUiState.Success(res)
                    }
                }
            } catch (e: CancellationException) {
                appendTrace("[CANCELED] Upload canceled by user.")
                _diagnosisUiState.value = DiagnosisUiState.Idle
            } catch (http: HttpException) {
                val msg = if (http.code() == 422) {
                    "Stage 1 rejected image quality (too small or corrupt). Please retake clear leaf photos."
                } else if (http.code() == 401) {
                    "Authentication required. Please sign in with Google."
                } else {
                    "Server error (${http.code()}). You may retry or queue offline with consent."
                }
                appendTrace("[ERROR] HTTP ${http.code()}")
                if (http.code() == 422) {
                    _diagnosisUiState.value = DiagnosisUiState.InsufficientEvidence(listOf(msg))
                } else {
                    _diagnosisUiState.value = DiagnosisUiState.Error(msg, canQueueOffline = true)
                }
            } catch (e: Exception) {
                val safeMsg = (e.message ?: "Network error").take(160)
                appendTrace("[OFFLINE/ERR] $safeMsg")
                _diagnosisUiState.value = DiagnosisUiState.Error(
                    "Connection issue: $safeMsg",
                    canQueueOffline = true
                )
            }
        }
    }

    fun cancelDiagnosis() {
        activeDiagnosisJob?.cancel()
        activeDiagnosisJob = null
        _diagnosisUiState.value = DiagnosisUiState.Idle
    }

    private fun appendTrace(line: String) {
        _traceLines.update { (it + line).takeLast(12) }
    }

    private suspend fun saveDiagnosisToCache(res: DiagnosisResponseDto) {
        val dao = database?.diagnosisDao() ?: return
        dao.upsertDiagnosis(
            CachedDiagnosisEntity(
                diagnosisId = res.diagnosisId,
                createdAtMillis = System.currentTimeMillis(),
                crop = res.crop,
                variety = res.varietyGuess?.name ?: _selectedVariety.value,
                diagnosticStatus = res.diagnosticStatus,
                diseaseNameEn = res.diagnosis?.nameEn ?: res.diagnosticStatus,
                diseaseNameKn = res.diagnosis?.nameKn ?: "",
                modelConfidence = res.modelConfidence,
                calibrationStatus = res.calibrationStatus,
                summaryJson = diagnosisAdapter.toJson(res),
                syncStatus = SyncStatus.SYNCED
            )
        )
    }

    private suspend fun appendFollowUpToCache(priorId: String, fu: FollowUpResponseDto) {
        val dao = database?.diagnosisDao() ?: return
        val existing = dao.getDiagnosisById(priorId) ?: return
        val list = runCatching { followUpListAdapter.fromJson(existing.followUpsJson)?.toMutableList() }
            .getOrNull() ?: mutableListOf()
        list.add(fu)
        dao.upsertDiagnosis(existing.copy(followUpsJson = followUpListAdapter.toJson(list)))
    }

    suspend fun queuePendingScan(consentGiven: Boolean, acres: Double = 3.0): Result<PendingScanEntity> {
        if (!consentGiven) {
            return Result.failure(IllegalStateException("Explicit consent is required to store photos for deferred upload."))
        }
        val dao = database?.diagnosisDao()
            ?: return Result.failure(IllegalStateException("Local database unavailable"))
        val photos = listOf("upper", "canopy", "underside").mapNotNull { _capturedPhotos.value[it] }
        if (photos.isEmpty()) {
            return Result.failure(IllegalStateException("No captured photos to queue."))
        }

        val currentQueue = dao.getPendingScansOnce().filter { it.status != SyncStatus.SYNCED }
        if (currentQueue.size >= SyncQueueGovernance.MAX_PENDING_ITEMS) {
            return Result.failure(IllegalStateException("Offline queue limit (${SyncQueueGovernance.MAX_PENDING_ITEMS}) reached."))
        }
        val additionalBytes = photos.sumOf { it.sizeBytes }
        if (SyncQueueGovernance.totalQueuedBytes(currentQueue) + additionalBytes > SyncQueueGovernance.MAX_TOTAL_BYTES) {
            return Result.failure(IllegalStateException("Offline queue storage limit (25 MB) exceeded."))
        }

        val now = System.currentTimeMillis()
        val refs = photos.map { QueuedImageRef(it.angle, it.localFilePath, it.sizeBytes) }
        val entity = PendingScanEntity(
            id = "pending_${UUID.randomUUID()}",
            idempotencyKey = lastIdempotencyKey ?: UUID.randomUUID().toString(),
            crop = _selectedCrop.value,
            variety = _selectedVariety.value,
            varietySource = _varietySource.value,
            district = "Haveri",
            acres = acres,
            farmerReportedSymptoms = _farmerReportedSymptoms.value.ifBlank { null },
            growthStage = _growthStage.value.ifBlank { null },
            followUpOfId = _followUpPriorDiagnosisId.value,
            treatmentAppliedNote = _followUpTreatmentNote.value.ifBlank { null },
            daysSinceLastScan = if (_followUpPriorDiagnosisId.value != null) _followUpDaysSinceLastScan.value else null,
            localImagePathsJson = SyncQueueGovernance.encodeImageRefs(refs),
            consentGiven = true,
            userConfirmedStale = false,
            status = SyncStatus.PENDING_SYNC,
            retryCount = 0,
            lastError = null,
            queuedAtMillis = now,
            expiresAtMillis = now + SyncQueueGovernance.TTL_MS
        )
        dao.upsertPendingScan(entity)
        clearAllCapturedPhotos(deleteFiles = false) // Files now owned by pending_scans until sync/cancel
        appContext?.let { SyncDiagnosesWorker.enqueue(it) }
        return Result.success(entity)
    }

    fun confirmStalePendingScan(id: String) {
        val dao = database?.diagnosisDao() ?: return
        scope.launch {
            val item = dao.getPendingScanById(id) ?: return@launch
            dao.upsertPendingScan(item.copy(userConfirmedStale = true, status = SyncStatus.PENDING_SYNC))
            appContext?.let { SyncDiagnosesWorker.enqueue(it) }
        }
    }

    fun cancelPendingScan(id: String) {
        val dao = database?.diagnosisDao() ?: return
        scope.launch {
            val item = dao.getPendingScanById(id)
            if (item != null) {
                val paths = SyncQueueGovernance.decodeImageRefs(item.localImagePathsJson).map { it.filePath }
                ImageCompressor.deletePrivateScanFiles(paths)
                dao.deletePendingScan(id)
            }
        }
    }

    fun syncPendingNow() {
        val dao = database?.diagnosisDao() ?: return
        val api = apiService ?: return
        scope.launch {
            SyncQueueGovernance.processPendingQueue(dao, api)
        }
    }

    fun refreshDiagnosisHistory() {
        val api = apiService ?: return
        val dao = database?.diagnosisDao()
        scope.launch {
            runCatching { api.getDiagnosisHistory() }.onSuccess { res ->
                if (dao != null && res.diagnoses.isNotEmpty()) {
                    val entities = res.diagnoses.map { d ->
                        CachedDiagnosisEntity(
                            diagnosisId = d.diagnosisId,
                            createdAtMillis = System.currentTimeMillis(),
                            crop = d.crop,
                            variety = d.varietyGuess?.name ?: "Unknown",
                            diagnosticStatus = d.diagnosticStatus,
                            diseaseNameEn = d.diagnosis?.nameEn ?: d.diagnosticStatus,
                            diseaseNameKn = d.diagnosis?.nameKn ?: "",
                            modelConfidence = d.modelConfidence,
                            calibrationStatus = d.calibrationStatus,
                            summaryJson = diagnosisAdapter.toJson(d),
                            followUpsJson = followUpListAdapter.toJson(d.followUps),
                            syncStatus = SyncStatus.SYNCED
                        )
                    }
                    dao.upsertDiagnoses(entities)
                }
            }
        }
    }

    suspend fun signInWithGoogle(activityContext: Context): Result<String> {
        val res = authProvider.signInWithGoogle(activityContext)
        _signedInAccount.value = authProvider.currentUserIdentifier()
        return res.map { it.email ?: it.displayName ?: it.uid }
    }

    fun signOut() {
        val savedToken = releasePrefs?.getString(AppReleaseMessagingService.KEY_FCM_TOKEN, null)
        val api = apiService
        if (api != null) {
            scope.launch {
                runCatching { api.deleteAlertNotificationToken(savedToken) }
            }
        }
        releasePrefs?.edit()?.putBoolean(AppReleaseMessagingService.KEY_ALERT_PUSH_OPT_IN, false)?.apply()
        authProvider.signOut()
        _signedInAccount.value = null
    }

    fun dismissUpdateBanner() {
        _updateBannerDismissed.value = true
    }

    /**
     * Checks once (on startup, Settings open, or manual tap) for a newer compatible release.
     * Never silently downloads or installs APKs. No background polling.
     */
    fun checkForAppUpdate(forceRefresh: Boolean = false) {
        if (_updateCheckLoading.value) return
        val metadataUrl = BuildConfig.RELEASE_METADATA_URL
        if (!AppUpdateChecker.isValidHttpsUrl(metadataUrl, allowLocalDebugHttp = BuildConfig.DEBUG)) {
            _updateCheckState.value = UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UNAVAILABLE,
                currentVersionCode = BuildConfig.VERSION_CODE,
                currentVersionName = BuildConfig.VERSION_NAME,
                message = "Update check URL must use HTTPS in release builds."
            )
            return
        }

        val api = apiService ?: run {
            _updateCheckState.value = UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UNAVAILABLE,
                currentVersionCode = BuildConfig.VERSION_CODE,
                currentVersionName = BuildConfig.VERSION_NAME,
                message = "Network client unavailable. Check your connection."
            )
            return
        }

        scope.launch {
            _updateCheckLoading.value = true
            try {
                // 1. Try configured backend metadata endpoint first
                var releaseInfo: AppReleaseInfo? = runCatching {
                    val res = api.getLatestAppRelease(
                        url = metadataUrl,
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        currentVersionName = BuildConfig.VERSION_NAME,
                        deviceSdk = Build.VERSION.SDK_INT,
                        refresh = forceRefresh
                    )
                    (res.latest ?: res.updateEvaluation?.latestRelease)?.let {
                        AppReleaseInfo(
                            tagName = it.tagName,
                            versionName = it.versionName,
                            versionCode = it.versionCode,
                            minSdk = it.minSdk,
                            releaseDate = it.releaseDate,
                            releaseNotes = it.releaseNotes,
                            downloadUrl = it.downloadUrl,
                            releasePageUrl = it.releasePageUrl,
                            apkAssetName = it.apkAssetName,
                            sha256Checksum = it.sha256Checksum,
                            source = it.source
                        )
                    }
                }.getOrNull()

                // 2. Zero-server fallback: check public GitHub Releases HTTPS API directly (works 24/7 on standalone phones)
                if (releaseInfo == null) {
                    releaseInfo = InAppApkUpdater.fetchLatestReleaseFromGitHub()
                }

                if (releaseInfo == null) {
                    _updateCheckState.value = UpdateEvaluationResult(
                        status = UpdateAvailabilityStatus.UNAVAILABLE,
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        currentVersionName = BuildConfig.VERSION_NAME,
                        message = "Offline or release feed unreachable. Please try again later."
                    )
                    return@launch
                }

                val evaluated = AppUpdateChecker.evaluateUpdateAvailability(
                    currentVersionCode = BuildConfig.VERSION_CODE,
                    currentVersionName = BuildConfig.VERSION_NAME,
                    deviceSdk = Build.VERSION.SDK_INT,
                    latestRelease = releaseInfo
                )
                _updateCheckState.value = evaluated
                if (forceRefresh && evaluated.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE) {
                    _updateBannerDismissed.value = false
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                _updateCheckState.value = UpdateEvaluationResult(
                    status = UpdateAvailabilityStatus.UNAVAILABLE,
                    currentVersionCode = BuildConfig.VERSION_CODE,
                    currentVersionName = BuildConfig.VERSION_NAME,
                    message = "Offline or server unreachable. Please try again later.",
                    errorDetail = e.message
                )
            } finally {
                _updateCheckLoading.value = false
            }
        }
    }

    /**
     * Downloads the signed APK in-app (only after explicit user tap on [Update]),
     * verifies SHA-256 checksum, and launches Android's Package Installer sheet directly.
     */
    fun startInAppUpdate(release: AppReleaseInfo) {
        val ctx = appContext ?: return
        val cur = _apkUpdateProgress.value
        if (cur is ApkUpdateProgress.Downloading || cur is ApkUpdateProgress.Verifying) return

        scope.launch {
            val result = InAppApkUpdater.downloadAndVerifyApk(ctx, release) { progress ->
                _apkUpdateProgress.value = progress
            }
            if (result is ApkUpdateProgress.ReadyToInstall) {
                val launched = InAppApkUpdater.launchPackageInstaller(ctx, result.apkFile)
                if (!launched) {
                    _apkUpdateProgress.value = ApkUpdateProgress.Error(
                        messageEn = "Could not open Android package installer on this device.",
                        messageKn = "ಈ ಸಾಧನದಲ್ಲಿ Android ಸ್ಥಾಪಕವನ್ನು ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."
                    )
                }
            }
        }
    }

    fun installDownloadedUpdateOrRequestPermission() {
        val ctx = appContext ?: return
        when (val cur = _apkUpdateProgress.value) {
            is ApkUpdateProgress.NeedsInstallPermission -> {
                if (InAppApkUpdater.canRequestInstallPackages(ctx)) {
                    _apkUpdateProgress.value = ApkUpdateProgress.ReadyToInstall(cur.apkFile)
                    InAppApkUpdater.launchPackageInstaller(ctx, cur.apkFile)
                } else {
                    InAppApkUpdater.openUnknownSourcesSettings(ctx)
                }
            }
            is ApkUpdateProgress.ReadyToInstall -> {
                InAppApkUpdater.launchPackageInstaller(ctx, cur.apkFile)
            }
            else -> Unit
        }
    }

    fun resetApkUpdateProgress() {
        _apkUpdateProgress.value = ApkUpdateProgress.Idle
    }

    fun setReleaseNotificationsOptIn(enabled: Boolean) {
        releasePrefs?.edit()?.putBoolean(AppReleaseMessagingService.KEY_OPT_IN, enabled)?.apply()
        _releaseNotificationsOptIn.value = enabled
        val context = appContext
        if (context != null) {
            AppReleaseMessagingService.ensureChannel(context)
        }

        scope.launch {
            if (enabled) {
                val topicResult = runCatching {
                    FirebaseMessaging.getInstance().subscribeToTopic(AppReleaseMessagingService.FCM_RELEASE_TOPIC)
                }
                if (topicResult.isFailure) {
                    _releaseNotificationStatus.value =
                        "Push notifications unavailable on this device. In-app update checks remain active."
                    return@launch
                }
                runCatching {
                    FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                        releasePrefs?.edit()?.putString(AppReleaseMessagingService.KEY_FCM_TOKEN, token)?.apply()
                        registerTokenWithBackend(token, optedIn = true)
                    }.addOnFailureListener {
                        _releaseNotificationStatus.value =
                            "Subscribed locally; device token registration unavailable. In-app update checks remain active."
                    }
                }
                _releaseNotificationStatus.value =
                    "Opted in to new release notifications (topic: ${AppReleaseMessagingService.FCM_RELEASE_TOPIC})."
            } else {
                runCatching {
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(AppReleaseMessagingService.FCM_RELEASE_TOPIC)
                }
                val savedToken = releasePrefs?.getString(AppReleaseMessagingService.KEY_FCM_TOKEN, null)
                val api = apiService
                if (api != null) {
                    runCatching { api.deleteNotificationToken(savedToken) }
                }
                releasePrefs?.edit()?.remove(AppReleaseMessagingService.KEY_FCM_TOKEN)?.apply()
                _releaseNotificationStatus.value =
                    "Release push notifications turned off. You will still see update notices inside the app."
            }
        }
    }

    fun refreshFcmTokenIfOptedIn(token: String) {
        val optedIn = releasePrefs?.getBoolean(AppReleaseMessagingService.KEY_OPT_IN, false) ?: false
        if (!optedIn) return
        releasePrefs?.edit()?.putString(AppReleaseMessagingService.KEY_FCM_TOKEN, token)?.apply()
        registerTokenWithBackend(token, optedIn = true)
    }

    private fun registerTokenWithBackend(token: String, optedIn: Boolean) {
        val api = apiService ?: return
        scope.launch {
            runCatching {
                api.registerNotificationToken(
                    NotificationRegisterRequestDto(
                        token = token,
                        optedIn = optedIn,
                        appVersionCode = BuildConfig.VERSION_CODE,
                        platform = "android"
                    )
                )
            }
        }
    }

    suspend fun submitExpertCase(
        consentClinical: Boolean,
        consentEvaluation: Boolean,
        proposedRx: String?
    ): Result<ExpertCaseDto> {
        if (!consentClinical) {
            return Result.failure(IllegalStateException("Clinical escalation consent is required."))
        }
        val api = apiService ?: return Result.failure(IllegalStateException("API client unavailable"))
        val diag = _latestDiagnosis.value
            ?: return Result.failure(IllegalStateException("No active diagnosis to escalate."))
        return runCatching {
            val res = api.submitExpertCase(
                ExpertSubmitRequestDto(
                    diagnosisId = diag.diagnosisId,
                    crop = diag.crop,
                    variety = diag.varietyGuess?.name ?: _selectedVariety.value,
                    acres = diag.economics?.acres ?: 3.0,
                    district = "Haveri",
                    farmerName = "Ramesh Gowda",
                    village = "Devihosur",
                    taluk = "Haveri",
                    diagnosis = ExpertDiagnosisBriefDto(
                        nameEn = diag.diagnosis?.nameEn ?: diag.diagnosticStatus,
                        confidence = diag.modelConfidence
                    ),
                    proposedRx = proposedRx,
                    leafAngles = _capturedPhotos.value.keys.toList(),
                    imageHashes = diag.imageHashes.map { it.sha256 },
                    consentGiven = true,
                    evaluationConsent = consentEvaluation
                )
            )
            refreshExpertCases()
            res.case
        }
    }

    fun refreshExpertCases() {
        val api = apiService ?: return
        scope.launch {
            _expertQueueLoading.value = true
            _expertQueueError.value = null
            runCatching { api.getExpertCases() }
                .onSuccess { res ->
                    _expertCases.value = res.cases
                    _expertQueueLoading.value = false
                }
                .onFailure { e ->
                    _expertQueueError.value = e.message ?: "Unable to load expert queue"
                    _expertQueueLoading.value = false
                }
        }
    }

    suspend fun submitExpertVerdict(
        caseId: String,
        verdict: String,
        verdictDiseaseName: String?,
        recommendedTreatmentIds: List<String>,
        notes: String
    ): Result<ExpertCaseDto> {
        val api = apiService ?: return Result.failure(IllegalStateException("API client unavailable"))
        return runCatching {
            val res = api.submitExpertVerdict(
                ExpertVerdictRequestDto(
                    caseId = caseId,
                    verdict = verdict,
                    verdictDiseaseName = verdictDiseaseName,
                    recommendedTreatmentIds = recommendedTreatmentIds,
                    notes = notes
                )
            )
            refreshExpertCases()
            res.case
        }
    }

    companion object {
        val DEFAULT_VARIETIES = listOf(
            VarietyCatalogDto("bpt_5204", "paddy", "BPT-5204 (Samba Mahsuri)", "ಸಾಂಬಾ ಮಸೂರಿ", 145, "Susceptible", 26.0, "High blast susceptibility; Haveri/Davangere favorite"),
            VarietyCatalogDto("ir_64", "paddy", "IR-64", "ಐಆರ್-64", 120, "Moderate", 24.0, "Wide adaptability; moderate blast tolerance"),
            VarietyCatalogDto("mtu_1010", "paddy", "MTU-1010 (Cottondora Sannalu)", "ಎಂ.ಟಿ.ಯು-1010", 120, "Moderate", 25.0, "Short duration high-tillering cultivar"),
            VarietyCatalogDto("co_86032", "sugarcane", "Co-86032 (Nayana)", "ಕೋ-86032", 360, "Moderate", 450.0, "Monitor Red Rot & early shoot borer"),
            VarietyCatalogDto("byadgi_kaddi", "chilli", "Byadgi Kaddi", "ಬ್ಯಾಡಗಿ ಕಡ್ಡಿ", 160, "Susceptible", 8.5, "Monitor anthracnose fruit rot & murda complex"),
            VarietyCatalogDto("arka_rakshak", "tomato", "Arka Rakshak (F1)", "ಅರ್ಕಾ ರಕ್ಷಕ್", 130, "High", 140.0, "Triple-resistant hybrid (ToLCV, bacterial wilt, early blight)"),
            VarietyCatalogDto("alphonso_hapus", "mango", "Alphonso (Badami)", "ಬಾದಾಮಿ ಮಾವು", 365, "Susceptible", 45.0, "Monitor powdery mildew & anthracnose at flowering"),
            VarietyCatalogDto("tmv_2", "groundnut", "TMV-2", "ಟಿ.ಎಂ.ವಿ-2", 110, "Susceptible", 8.0, "Monitor Tikka leaf spot at 35-55 DAS"),
            VarietyCatalogDto("nk_6240", "maize", "NK-6240", "ಎನ್.ಕೆ-6240", 115, "Moderate", 26.0, "Monitor Fall Armyworm whorl damage")
        )
    }
}
