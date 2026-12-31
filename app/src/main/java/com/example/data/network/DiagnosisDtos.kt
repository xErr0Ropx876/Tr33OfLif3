package com.example.data.network

import com.squareup.moshi.JsonClass

@JsonClass(generateAdapter = true)
data class ImagePayloadDto(
    val angle: String,
    val mimeType: String,
    val dataBase64: String,
    val sizeBytes: Long? = null,
    val clientCapturedAt: String? = null
)

@JsonClass(generateAdapter = true)
data class SeedTagEvidenceDto(
    val varietyName: String? = null,
    val lotNo: String? = null,
    val certification: String? = null,
    val confidence: Double? = null,
    val source: String? = null
)

@JsonClass(generateAdapter = true)
data class DiagnoseRequestDto(
    val images: List<ImagePayloadDto>,
    val crop: String,
    val variety: String? = null,
    val varietySource: String = "registry",
    val seedTagData: SeedTagEvidenceDto? = null,
    val district: String = "Haveri",
    val growthStage: String? = null,
    val farmerReportedSymptoms: String? = null,
    val acres: Double = 3.0,
    val consentEvaluationDataUse: Boolean? = false
)

@JsonClass(generateAdapter = true)
data class FollowUpRequestDto(
    val priorDiagnosisId: String,
    val images: List<ImagePayloadDto>,
    val farmerReportedSymptoms: String? = null,
    val growthStage: String? = null,
    val daysSinceLastScan: Int? = null,
    val treatmentAppliedNote: String? = null
)

@JsonClass(generateAdapter = true)
data class OcrSeedTagRequestDto(
    val image: ImagePayloadDto
)

@JsonClass(generateAdapter = true)
data class OcrSeedTagResponseDto(
    val varietyName: String? = null,
    val lotNo: String? = null,
    val certification: String? = null,
    val certificationConfidence: Double? = null,
    val ocrStatus: String? = null,
    val disclaimer: String? = null
)

@JsonClass(generateAdapter = true)
data class VarietyGuessDto(
    val name: String,
    val confidence: Double,
    val sourceNote: String
)

@JsonClass(generateAdapter = true)
data class ImageQualityDto(
    val score: Double = 0.0,
    val technicalGrade: String = "MEDIUM",
    val missingAngles: List<String> = emptyList(),
    val issues: List<String> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ConfidenceBreakdownDto(
    val angleCompleteness: String,
    val visualClarity: String,
    val differentialAmbiguity: String
)

@JsonClass(generateAdapter = true)
data class DiagnosisDetailDto(
    val nameEn: String,
    val nameKn: String = "",
    val pathogen: String = "Unidentified",
    val type: String = "unknown",
    val confidence: Double = 0.0,
    val severity: String = "unknown",
    val severityLevel: String = "UNKNOWN",
    val symptoms: List<String> = emptyList(),
    val reasoning: String = ""
)

@JsonClass(generateAdapter = true)
data class VisualEvidenceDto(
    val symptom: String,
    val plantPart: String = "leaf",
    val description: String = "",
    val region: String = "lamina",
    val extent: String = "localized",
    val strength: String = "MEDIUM",
    val angle: String = "upper",
    val observationType: String = "DIRECT_VISUAL"
)

@JsonClass(generateAdapter = true)
data class DifferentialDto(
    val name: String,
    val scientificName: String? = null,
    val confidence: Double = 0.0,
    val modelConfidence: Double = 0.0,
    val supportingSymptoms: List<String> = emptyList(),
    val contradictingEvidence: List<String> = emptyList(),
    val missingEvidence: List<String> = emptyList(),
    val reasoning: String? = null
)

@JsonClass(generateAdapter = true)
data class ValidationRangeDto(
    val minPct: Double,
    val maxPct: Double,
    val citation: String
)

@JsonClass(generateAdapter = true)
data class TreatmentDto(
    val id: String,
    val nameEn: String,
    val nameKn: String,
    val type: String,
    val compatibleCrops: List<String> = emptyList(),
    val compatibleDiseases: List<String> = emptyList(),
    val activeIngredient: String = "",
    val formulation: String = "",
    val dosage: String = "",
    val dosagePerAcre: String = "",
    val waterPerAcre: String = "",
    val applicationMethod: String = "",
    val applicationInterval: String = "",
    val phiDays: Int? = null,
    val reiHours: Int? = null,
    val pricePerAcre: Double = 0.0,
    val efficacy: Double? = null,
    val locallyValidatedProtectionRange: ValidationRangeDto? = null,
    val applicationWindow: String = "",
    val precautionEn: String = "",
    val precautionKn: String = "",
    val verified: Boolean = false,
    val verificationStatus: String = "UNVERIFIED_CANDIDATE",
    val expertApprovalStatus: String = "PENDING",
    val approvedBy: String? = null,
    val approvedAt: String? = null,
    val lastVerifiedDate: String? = null,
    val source: String = ""
)

@JsonClass(generateAdapter = true)
data class RejectedTreatmentDto(
    val id: String,
    val reason: String
)

@JsonClass(generateAdapter = true)
data class MetricValueDto(
    val status: String = "UNAVAILABLE",
    val amountInr: Double? = null,
    val reason: String? = null
)

@JsonClass(generateAdapter = true)
data class PriceValidationDto(
    val priceStatus: String = "MISSING",
    val modalPricePerQuintal: Double? = null,
    val marketName: String? = null,
    val priceSource: String? = null,
    val priceTimestamp: String? = null,
    val priceUnit: String? = null,
    val frequency: String? = null,
    val stalenessReason: String? = null
)

@JsonClass(generateAdapter = true)
data class EconomicsAssumptionsDto(
    val acres: Double? = null,
    val expectedYieldQuintalsPerAcre: Double? = null,
    val diseaseSeverity: String? = null,
    val estimatedLossPctApplied: Double? = null
)

@JsonClass(generateAdapter = true)
data class EconomicsDto(
    val acres: Double? = null,
    val crop: String? = null,
    val expectedYieldQuintals: Double? = null,
    val yieldAtRiskPct: Double? = null,
    val priceValidation: PriceValidationDto? = null,
    val treatmentExpenditure: MetricValueDto? = null,
    val estimatedCropValueAtRisk: MetricValueDto? = null,
    val potentialValueProtected: MetricValueDto? = null,
    val estimatedNetSavings: MetricValueDto? = null,
    val modalPricePerQuintal: Double? = null,
    val yieldAtRiskAmount: Double? = null,
    val treatmentCostTotal: Double? = null,
    val netProtectedAmount: Double? = null,
    val assumptions: List<String> = emptyList(),
    val nonGuaranteeNotice: String? = null,
    val calculationFormula: String? = null,
    val status: String = "AVAILABLE",
    val statusReason: String? = null,
    val priceSource: String? = null,
    val priceTimestamp: String? = null,
    val priceUnit: String? = null,
    val marketName: String? = null,
    val apmcPricePerQuintal: Double? = null,
    val mspPerQuintal: Double? = null,
    val treatmentCostPerAcre: Double? = null,
    val totalTreatmentCost: Double? = null,
    val cropValueAtRiskTotal: Double? = null,
    val potentialValueProtectedTotal: Double? = null,
    val estimatedNetSavingsTotal: Double? = null,
    val disclaimer: String? = null
) {
    val displayTreatmentCost: Double?
        get() = totalTreatmentCost ?: treatmentCostTotal ?: treatmentExpenditure?.amountInr
    val displayCropValueAtRisk: Double?
        get() = cropValueAtRiskTotal ?: yieldAtRiskAmount ?: estimatedCropValueAtRisk?.amountInr
    val displayPotentialProtected: Double?
        get() = potentialValueProtectedTotal ?: potentialValueProtected?.amountInr
    val displayNetSavings: Double?
        get() = estimatedNetSavingsTotal ?: netProtectedAmount ?: estimatedNetSavings?.amountInr
    val displayMarketName: String?
        get() = marketName ?: priceValidation?.marketName
    val displayPriceSource: String?
        get() = priceSource ?: priceValidation?.priceSource
    val displayDisclaimer: String?
        get() = disclaimer ?: nonGuaranteeNotice
    val displayStatus: String
        get() = if (status != "UNAVAILABLE") status else (estimatedNetSavings?.status ?: priceValidation?.priceStatus ?: "INTEGRITY_CHECKED")
}

@JsonClass(generateAdapter = true)
data class TraceStageDto(
    val name: String,
    val latencyMs: Long = 0,
    val status: String = "OK"
)

@JsonClass(generateAdapter = true)
data class TraceDto(
    val model: String = "",
    val provider: String = "",
    val promptVersion: String = "",
    val referenceVersion: String = "",
    val latencyMs: Long = 0,
    val cacheHit: Boolean = false,
    val coalesced: Boolean = false,
    val imageCount: Int = 0,
    val totalSizeBytes: Long = 0,
    val stages: List<TraceStageDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ImageHashDto(
    val angle: String,
    val sha256: String,
    val decodedBytes: Long = 0,
    val width: Int = 0,
    val height: Int = 0
)

@JsonClass(generateAdapter = true)
data class DiagnosisResponseDto(
    val diagnosisId: String,
    val diagnosticStatus: String,
    val promptVersion: String = "",
    val referenceVersion: String = "",
    val isPlant: Boolean = true,
    val nonPlantReason: String? = null,
    val crop: String = "unknown",
    val varietyGuess: VarietyGuessDto? = null,
    val imageQuality: ImageQualityDto? = null,
    val healthClassification: String = "UNKNOWN",
    val wholePlantAssessable: Boolean = false,
    val modelConfidence: Double = 0.0,
    val calibratedProbability: Double? = null,
    val calibrationStatus: String = "UNCALIBRATED",
    val confidenceLabelEn: String = "AI-Estimated Confidence",
    val confidenceLabelKn: String = "",
    val confidenceBreakdown: ConfidenceBreakdownDto? = null,
    val diagnosis: DiagnosisDetailDto? = null,
    val visualEvidence: List<VisualEvidenceDto> = emptyList(),
    val differentials: List<DifferentialDto> = emptyList(),
    val differentialSummary: String = "",
    val treatmentIds: List<String> = emptyList(),
    val treatments: List<TreatmentDto> = emptyList(),
    val rejectedTreatments: List<RejectedTreatmentDto> = emptyList(),
    val economics: EconomicsDto? = null,
    val limitations: List<String> = emptyList(),
    val needsExpert: Boolean = false,
    val imageHashes: List<ImageHashDto> = emptyList(),
    val createdAt: String = "",
    val trace: TraceDto? = null,
    val idempotentReplay: Boolean? = null,
    val followUps: List<FollowUpResponseDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class FollowUpResponseDto(
    val followUpId: String,
    val priorDiagnosisId: String,
    val diagnosticStatus: String,
    val comparisonStatus: String,
    val independentAssessment: DiagnosisResponseDto,
    val visualChangeSummaryEn: String,
    val visualChangeSummaryKn: String = "",
    val matchingPartsCompared: List<String> = emptyList(),
    val comparisonCaveats: List<String> = emptyList(),
    val nonCausalDisclaimer: String = "",
    val needsExpert: Boolean = false,
    val createdAt: String = ""
)

@JsonClass(generateAdapter = true)
data class DiagnosisHistoryItemDto(
    val diagnosisId: String,
    val diagnosticStatus: String = "AI_DIAGNOSIS_COMPLETED",
    val crop: String = "paddy",
    val varietyGuess: VarietyGuessDto? = null,
    val modelConfidence: Double = 0.0,
    val calibrationStatus: String = "UNCALIBRATED",
    val healthClassification: String = "UNKNOWN",
    val diagnosis: DiagnosisDetailDto? = null,
    val treatments: List<TreatmentDto> = emptyList(),
    val economics: EconomicsDto? = null,
    val limitations: List<String> = emptyList(),
    val needsExpert: Boolean = false,
    val createdAt: String = "",
    val followUps: List<FollowUpResponseDto> = emptyList(),
    val fullResponse: DiagnosisResponseDto? = null
)

@JsonClass(generateAdapter = true)
data class DiagnosisHistoryResponseDto(
    val diagnoses: List<DiagnosisResponseDto> = emptyList(),
    val count: Int = 0
)

@JsonClass(generateAdapter = true)
data class VarietyCatalogDto(
    val id: String,
    val crop: String,
    val name: String,
    val kannadaName: String = "",
    val durationDays: Int = 120,
    val blastResistance: String = "Moderate",
    val yieldPerAcreQuintals: Double = 20.0,
    val notes: String = ""
)

@JsonClass(generateAdapter = true)
data class ReferenceAllResponseDto(
    val referenceVersion: String = "",
    val treatments: Map<String, TreatmentDto> = emptyMap(),
    val candidateTreatments: List<TreatmentDto> = emptyList(),
    val varieties: List<VarietyCatalogDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ExpertDiagnosisBriefDto(
    val nameEn: String,
    val confidence: Double
)

@JsonClass(generateAdapter = true)
data class ExpertSubmitRequestDto(
    val diagnosisId: String? = null,
    val crop: String,
    val variety: String,
    val acres: Double = 3.0,
    val district: String = "Haveri",
    val farmerName: String? = null,
    val village: String? = null,
    val taluk: String? = null,
    val diagnosis: ExpertDiagnosisBriefDto? = null,
    val proposedRx: String? = null,
    val leafAngles: List<String>? = null,
    val imageHashes: List<String>? = null,
    val consentGiven: Boolean,
    val evaluationConsent: Boolean = false
)

@JsonClass(generateAdapter = true)
data class ExpertCaseVerdictDto(
    val action: String,
    val verdictDiseaseName: String? = null,
    val recommendedTreatmentIds: List<String> = emptyList(),
    val notes: String = "",
    val reviewerUid: String = "",
    val verifiedAt: String = ""
)

@JsonClass(generateAdapter = true)
data class ExpertCaseDto(
    val id: String,
    val diagnosisId: String? = null,
    val farmerUid: String? = null,
    val farmerName: String? = null,
    val village: String? = null,
    val taluk: String? = null,
    val district: String? = null,
    val crop: String,
    val variety: String = "Unknown",
    val acres: Double? = null,
    val preliminaryDiagnosis: String = "Unverified Condition",
    val confidence: Double = 0.0,
    val status: String = "pending",
    val urgency: String = "medium",
    val submittedAt: String = "",
    val leafAngles: List<String> = emptyList(),
    val proposedRx: String? = null,
    val consentGiven: Boolean = true,
    val evaluationConsent: Boolean = false,
    val verdict: ExpertCaseVerdictDto? = null
)

@JsonClass(generateAdapter = true)
data class ExpertSubmitResponseDto(
    val status: String,
    val case: ExpertCaseDto
)

@JsonClass(generateAdapter = true)
data class ExpertCasesResponseDto(
    val totalInQueue: Int = 0,
    val verifiedCount: Int = 0,
    val cluster: String = "HAVERI",
    val cases: List<ExpertCaseDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ExpertVerdictRequestDto(
    val caseId: String,
    val verdict: String,
    val verdictDiseaseName: String? = null,
    val recommendedTreatmentIds: List<String> = emptyList(),
    val notes: String
)

@JsonClass(generateAdapter = true)
data class ExpertVerdictResponseDto(
    val status: String,
    val case: ExpertCaseDto
)

@JsonClass(generateAdapter = true)
data class MandiLatestItemDto(
    val docId: String? = null,
    val marketName: String? = null,
    val marketId: String? = null,
    val district: String? = null,
    val commodity: String? = null,
    val commodityId: String? = null,
    val variety: String? = null,
    val grade: String? = null,
    val modalPrice: Double? = null,
    val prevModal: Double? = null,
    val delta: Double? = null,
    val pctChange: Double? = null,
    val minPrice: Double? = null,
    val maxPrice: Double? = null,
    val arrivals: Double? = null,
    val arrivalsUnit: String? = null,
    val arrivalsAvailable: Boolean? = null,
    val unit: String? = null,
    val date: String? = null,
    val source: String? = null,
    val isTopRate: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class MandiLatestResponseDto(
    val latest: Map<String, MandiLatestItemDto>? = null
)

@JsonClass(generateAdapter = true)
data class MandiVillageOptionDto(
    val village: String,
    val villageKn: String? = null,
    val lat: Double,
    val lng: Double
)

@JsonClass(generateAdapter = true)
data class MandiTalukOptionDto(
    val taluk: String,
    val talukKn: String = "",
    val villages: List<MandiVillageOptionDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class MandiDistrictOptionDto(
    val district: String,
    val districtKn: String = "",
    val taluks: List<MandiTalukOptionDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class MandiLocationsResponseDto(
    val coordinateSource: String = "",
    val distanceMethod: String = "",
    val districts: List<MandiDistrictOptionDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class MandiFreshnessDto(
    val status: String = "unavailable",
    val lastUpdatedAt: String? = null,
    val latestObservationDate: String? = null,
    val ageHours: Double? = null,
    val maxFreshAgeHours: Int = 48,
    val reason: String = ""
)

@JsonClass(generateAdapter = true)
data class MandiCommoditySummaryDto(
    val commodityId: String,
    val commodity: String,
    val commodityKn: String = "",
    val modalPrice: Double,
    val priceUnit: String = "₹/quintal",
    val date: String = "",
    val arrivals: Double? = null,
    val arrivalsUnit: String? = null,
    val arrivalsAvailable: Boolean = false,
    val source: String = ""
)

@JsonClass(generateAdapter = true)
data class NearbyMarketDto(
    val marketId: String,
    val marketName: String,
    val marketNameKn: String = "",
    val district: String,
    val districtKn: String = "",
    val taluk: String = "",
    val lat: Double,
    val lng: Double,
    val distanceKm: Double,
    val distanceType: String = "STRAIGHT_LINE",
    val coordinatePrecision: String = "TOWN_CENTROID",
    val coordinateSource: String = "",
    val latestDate: String? = null,
    val commoditiesReported: Int = 0,
    val hasData: Boolean = false,
    val arrivalsAvailable: Boolean = false,
    val source: String? = null,
    val freshness: String = "unavailable",
    val topCommodity: MandiCommoditySummaryDto? = null,
    val commodities: List<MandiCommoditySummaryDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class NearbySearchCenterDto(
    val mode: String = "manual",
    val label: String = "",
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val radiusKm: Int = 75
)

@JsonClass(generateAdapter = true)
data class NearbyMarketsResponseDto(
    val searchCenter: NearbySearchCenterDto? = null,
    val count: Int = 0,
    val distanceNote: String = "",
    val freshness: MandiFreshnessDto? = null,
    val source: String = "Unavailable",
    val markets: List<NearbyMarketDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class CropTrendPointDto(
    val date: String,
    val modalPrice: Double,
    val minPrice: Double? = null,
    val maxPrice: Double? = null,
    val arrivals: Double? = null,
    val arrivalsUnit: String? = null,
    val arrivalsAvailable: Boolean = false,
    val source: String = ""
)

@JsonClass(generateAdapter = true)
data class CropTrendItemDto(
    val commodityId: String,
    val commodity: String,
    val commodityKn: String = "",
    val priceUnit: String = "₹/quintal",
    val observationCount: Int = 0,
    val firstDate: String = "",
    val latestDate: String = "",
    val latestModalPrice: Double = 0.0,
    val earliestModalPrice: Double = 0.0,
    val minModalPrice: Double = 0.0,
    val maxModalPrice: Double = 0.0,
    val avgModalPrice: Double = 0.0,
    val priceChangeAmount: Double? = null,
    val priceChangePct: Double? = null,
    val priceTrend: String = "INSUFFICIENT_HISTORY",
    val frequencyTrend: String = "INSUFFICIENT_HISTORY",
    val arrivalsAvailable: Boolean = false,
    val latestArrivals: Double? = null,
    val totalReportedArrivals: Double? = null,
    val arrivalsUnit: String? = null,
    val arrivalsObservationCount: Int = 0,
    val arrivalsNote: String = "",
    val sources: List<String> = emptyList(),
    val history: List<CropTrendPointDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class TrendPeriodDto(
    val startDate: String? = null,
    val endDate: String? = null,
    val totalObservations: Int = 0,
    val distinctDates: Int = 0,
    val commoditiesCount: Int = 0
)

@JsonClass(generateAdapter = true)
data class TrendMethodologyDto(
    val priceChangeMethod: String = "",
    val frequencyMethod: String = "",
    val arrivalsPolicy: String = "",
    val forecastNotice: String = ""
)

@JsonClass(generateAdapter = true)
data class MarketTrendMarketDto(
    val marketId: String,
    val marketName: String,
    val marketNameKn: String = "",
    val district: String,
    val districtKn: String = ""
)

@JsonClass(generateAdapter = true)
data class MarketTrendsResponseDto(
    val market: MarketTrendMarketDto? = null,
    val period: TrendPeriodDto? = null,
    val freshness: MandiFreshnessDto? = null,
    val hasEnoughHistory: Boolean = false,
    val methodology: TrendMethodologyDto? = null,
    val crops: List<CropTrendItemDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class AppReleaseMetadataDto(
    val tagName: String,
    val versionName: String,
    val versionCode: Int,
    val minSdk: Int = 24,
    val releaseDate: String = "",
    val releaseNotes: String = "",
    val downloadUrl: String,
    val releasePageUrl: String,
    val apkAssetName: String? = null,
    val sha256Checksum: String? = null,
    val source: String = "db"
)

@JsonClass(generateAdapter = true)
data class AppUpdateEvaluationDto(
    val status: String = "UNAVAILABLE",
    val currentVersionCode: Int = 0,
    val currentVersionName: String = "0.0.0",
    val latestRelease: AppReleaseMetadataDto? = null,
    val message: String = ""
)

@JsonClass(generateAdapter = true)
data class AppReleaseCheckResponseDto(
    val latest: AppReleaseMetadataDto? = null,
    val updateEvaluation: AppUpdateEvaluationDto? = null
)

@JsonClass(generateAdapter = true)
data class NotificationRegisterRequestDto(
    val token: String,
    val optedIn: Boolean,
    val appVersionCode: Int? = null,
    val platform: String = "android"
)

@JsonClass(generateAdapter = true)
data class NotificationRegisterResponseDto(
    val status: String = "",
    val topic: String = "",
    val optedIn: Boolean = false
)

@JsonClass(generateAdapter = true)
data class NotificationOptOutResponseDto(
    val status: String = "",
    val deletedCount: Int = 0
)

@JsonClass(generateAdapter = true)
data class AlertItemDto(
    val id: String,
    val district: String = "Haveri",
    val type: String = "weather",
    val severity: String = "info",
    val titleEn: String = "",
    val titleKn: String = "",
    val bodyEn: String = "",
    val bodyKn: String = "",
    val createdAt: String = "",
    val updatedAt: String? = null,
    val expiresAt: String? = null,
    val source: String? = null,
    val sourceType: String? = null,
    val affectedArea: String? = null,
    val timeWindowStart: String? = null,
    val timeWindowEnd: String? = null,
    val freshness: String? = null,
    val marketId: String? = null,
    val actionType: String? = null,
    val actionTarget: String? = null,
    val isRead: Boolean = false
)

@JsonClass(generateAdapter = true)
data class AlertSourceStatusDto(
    val status: String = "unavailable",
    val source: String = "",
    val updatedAt: String? = null,
    val freshness: String = "unavailable",
    val message: String = ""
)

@JsonClass(generateAdapter = true)
data class AlertsListResponseDto(
    val alerts: List<AlertItemDto> = emptyList(),
    val total: Int = 0,
    val unreadCount: Int = 0,
    val sourceStatus: Map<String, AlertSourceStatusDto> = emptyMap(),
    val generatedAt: String? = null
)

@JsonClass(generateAdapter = true)
data class AlertRefreshRequestDto(
    val district: String = "Haveri",
    val lat: Double? = null,
    val lng: Double? = null
)

@JsonClass(generateAdapter = true)
data class AlertReadResponseDto(
    val status: String = "",
    val alertId: String? = null,
    val markedCount: Int? = null
)

@JsonClass(generateAdapter = true)
data class AlertReadAllRequestDto(
    val district: String = "Haveri",
    val alertIds: List<String> = emptyList()
)

@JsonClass(generateAdapter = true)
data class AlertPreferencesDto(
    val weather: Boolean = true,
    val price: Boolean = true,
    val disease: Boolean = true,
    val cash: Boolean = true,
    val insurance: Boolean = false,
    val follow_up: Boolean = true,
    val pushEnabled: Boolean = false,
    val quietHoursEnabled: Boolean = true,
    val quietHoursStart: String = "22:00",
    val quietHoursEnd: String = "07:00",
    val severeWeatherBypassQuietHours: Boolean = true,
    val district: String = "Haveri"
)

@JsonClass(generateAdapter = true)
data class AlertTokenRegisterRequestDto(
    val token: String,
    val district: String = "Haveri",
    val optedIn: Boolean,
    val platform: String = "android"
)

