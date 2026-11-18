package com.example.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.squareup.moshi.JsonClass

@Entity(tableName = "cached_diagnoses")
data class CachedDiagnosisEntity(
    @PrimaryKey val diagnosisId: String,
    val createdAtMillis: Long,
    val crop: String,
    val variety: String,
    val diagnosticStatus: String,
    val diseaseNameEn: String,
    val diseaseNameKn: String,
    val modelConfidence: Double,
    val calibrationStatus: String = "UNCALIBRATED",
    val summaryJson: String,
    val followUpsJson: String = "[]",
    val syncStatus: String = "SYNCED"
)

@JsonClass(generateAdapter = true)
data class QueuedImageRef(
    val angle: String,
    val filePath: String,
    val sizeBytes: Long
)

@Entity(tableName = "pending_scans")
data class PendingScanEntity(
    @PrimaryKey val id: String,
    val idempotencyKey: String,
    val crop: String,
    val variety: String,
    val varietySource: String,
    val district: String,
    val acres: Double,
    val farmerReportedSymptoms: String?,
    val growthStage: String?,
    val followUpOfId: String?,
    val treatmentAppliedNote: String?,
    val daysSinceLastScan: Int?,
    val localImagePathsJson: String,
    val consentGiven: Boolean,
    val userConfirmedStale: Boolean = false,
    val status: String = SyncStatus.PENDING_SYNC,
    val retryCount: Int = 0,
    val lastError: String? = null,
    val queuedAtMillis: Long,
    val expiresAtMillis: Long
)

object SyncStatus {
    const val PENDING_SYNC = "PENDING_SYNC"
    const val SYNCED = "SYNCED"
    const val SYNC_FAILED = "SYNC_FAILED"
}
