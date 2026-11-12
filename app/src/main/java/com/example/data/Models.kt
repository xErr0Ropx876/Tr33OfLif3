package com.example.data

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
    val balance: Int, // in thousands or direct value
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
    val titleEn: String,
    val titleKn: String,
    val descriptionEn: String,
    val descriptionKn: String,
    val timestamp: String,
    val actionTextEn: String,
    val actionTextKn: String,
    val isUnread: Boolean,
    val audioNoteSeconds: Int = 45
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
    val isResolved: Boolean = false
)

enum class CaseUrgency {
    HIGH, MEDIUM, ROUTINE
}

data class LeafAngleSlot(
    val id: Int,
    val titleEn: String,
    val titleKn: String,
    val isCaptured: Boolean,
    val imageUri: String? = null
)
