package com.example.data

import com.example.data.network.DiagnosisResponseDto
import com.example.data.network.FollowUpResponseDto

data class CropActivity(
    val id: String,
    val nameEn: String,
    val nameKn: String,
    val type: ActivityType,
    val varietyEn: String,
    val varietyKn: String,
    val area: String,
    val sowMonth: String,
    val harvestMonth: String,
    val statusAlert: String,
    val monthlyEstimate: Int,
    val isAlertUrgent: Boolean = false
)

enum class ActivityType {
    CROP, LIVESTOCK, OFF_FARM
}

data class CashMonth(
    val month: String,
    val balance: Int,
    val inflow: Int,
    val outflow: Int,
    val status: MonthStatus
)

enum class MonthStatus {
    SAFE, LOW, SHORTFALL
}

data class MandiPrice(
    val cropNameEn: String,
    val cropNameKn: String,
    val variety: String,
    val market: String,
    val price: Int,
    val unit: String,
    val change: String,
    val isPositive: Boolean
)

data class FarmAlert(
    val id: String,
    val category: AlertCategory,
    val severity: String = "info",
    val titleEn: String,
    val titleKn: String,
    val descriptionEn: String,
    val descriptionKn: String,
    val timestamp: String,
    val actionTextEn: String,
    val actionTextKn: String,
    val isUnread: Boolean,
    val source: String = "",
    val sourceType: String = "",
    val freshness: String = "unavailable",
    val affectedArea: String? = null,
    val timeWindow: String? = null,
    val expiresAt: String? = null,
    val actionType: String = "none",
    val actionTarget: String? = null,
    val audioNoteSeconds: Int = 0
)

data class AlertSourceStatusItem(
    val key: String,
    val status: String,
    val source: String,
    val freshness: String,
    val updatedAt: String? = null,
    val message: String = ""
)

data class AlertPreferencesModel(
    val weather: Boolean = true,
    val price: Boolean = true,
    val disease: Boolean = true,
    val cash: Boolean = true,
    val insurance: Boolean = false,
    val followUp: Boolean = true,
    val pushEnabled: Boolean = false,
    val quietHoursEnabled: Boolean = true,
    val quietHoursStart: String = "22:00",
    val quietHoursEnd: String = "07:00",
    val severeWeatherBypassQuietHours: Boolean = true,
    val district: String = "Haveri"
)

enum class AlertCategory {
    ALL, WEATHER, PRICE, DISEASE, CASH, INSURANCE, FOLLOW_UP
}

data class BuyerRecord(
    val name: String,
    val avgDelay: String,
    val reliabilityEn: String,
    val reliabilityKn: String,
    val rating: String,
    val isSevereDelay: Boolean = false
)

data class ScenarioOption(
    val id: String,
    val titleEn: String,
    val titleKn: String,
    val descriptionEn: String,
    val descriptionKn: String,
    val julyGap: Int,
    val annualProfit: Int,
    val profitGain: Int,
    val riskLevelEn: String,
    val riskLevelKn: String,
    val highlightChipEn: String
)

data class TriageCase(
    val id: String,
    val crop: String,
    val variety: String,
    val taluk: String,
    val pathogenEn: String,
    val pathogenScientific: String,
    val aiConfidence: Int,
    val slaRemaining: String,
    val urgency: CaseUrgency,
    val isResolved: Boolean = false,
    val notes: String? = null
)

enum class CaseUrgency {
    HIGH, MEDIUM, ROUTINE
}

data class CapturedAnglePhoto(
    val angle: String, // "upper", "canopy", "underside"
    val localFilePath: String,
    val sizeBytes: Long
)

sealed class DiagnosisUiState {
    data object Idle : DiagnosisUiState()
    data class Validating(val message: String) : DiagnosisUiState()
    data class Uploading(val progressPct: Int) : DiagnosisUiState()
    data object Analyzing : DiagnosisUiState()
    data class Success(
        val result: DiagnosisResponseDto,
        val followUp: FollowUpResponseDto? = null
    ) : DiagnosisUiState()
    data class NotAPlant(val result: DiagnosisResponseDto) : DiagnosisUiState()
    data class InsufficientEvidence(
        val issues: List<String>,
        val result: DiagnosisResponseDto? = null
    ) : DiagnosisUiState()
    data class AiUnavailable(
        val message: String,
        val ruleGuidanceResult: DiagnosisResponseDto? = null
    ) : DiagnosisUiState()
    data class Error(
        val message: String,
        val canQueueOffline: Boolean = true
    ) : DiagnosisUiState()
}
