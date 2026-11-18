package com.example.data.sync

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.data.ImageCompressor
import com.example.data.local.AppDatabase
import com.example.data.local.CachedDiagnosisEntity
import com.example.data.local.DiagnosisDao
import com.example.data.local.PendingScanEntity
import com.example.data.local.QueuedImageRef
import com.example.data.local.SyncStatus
import com.example.data.network.ApiService
import com.example.data.network.DiagnoseRequestDto
import com.example.data.network.DiagnosisResponseDto
import com.example.data.network.FollowUpRequestDto
import com.example.data.network.FollowUpResponseDto
import com.example.data.network.ImagePayloadDto
import com.example.data.network.RetrofitClient
import com.squareup.moshi.Types
import java.io.File

object SyncQueueGovernance {
    const val STALE_THRESHOLD_MS = 24L * 60L * 60L * 1000L
    const val TTL_MS = 7L * 24L * 60L * 60L * 1000L
    const val MAX_PENDING_ITEMS = 10
    const val MAX_TOTAL_BYTES = 25L * 1024L * 1024L

    private val imageListType = Types.newParameterizedType(List::class.java, QueuedImageRef::class.java)
    private val imageListAdapter = RetrofitClient.moshi.adapter<List<QueuedImageRef>>(imageListType)
    private val diagnosisAdapter = RetrofitClient.moshi.adapter(DiagnosisResponseDto::class.java)
    private val followUpListType = Types.newParameterizedType(List::class.java, FollowUpResponseDto::class.java)
    private val followUpListAdapter = RetrofitClient.moshi.adapter<List<FollowUpResponseDto>>(followUpListType)

    fun encodeImageRefs(refs: List<QueuedImageRef>): String = imageListAdapter.toJson(refs)

    fun decodeImageRefs(json: String): List<QueuedImageRef> =
        try {
            imageListAdapter.fromJson(json) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }

    fun isStale(item: PendingScanEntity, nowMillis: Long = System.currentTimeMillis()): Boolean {
        return (nowMillis - item.queuedAtMillis) > STALE_THRESHOLD_MS && !item.userConfirmedStale
    }

    fun totalQueuedBytes(items: List<PendingScanEntity>): Long {
        return items.sumOf { item ->
            decodeImageRefs(item.localImagePathsJson).sumOf { it.sizeBytes }
        }
    }

    suspend fun processPendingQueue(
        dao: DiagnosisDao,
        api: ApiService,
        nowMillis: Long = System.currentTimeMillis()
    ): SyncBatchReport {
        var synced = 0
        var pausedStale = 0
        var failed = 0
        var expiredCleaned = 0

        // 1. Purge expired items & delete their temp blobs
        val expired = dao.getExpiredPendingScans(nowMillis)
        expired.forEach { item ->
            ImageCompressor.deletePrivateScanFiles(decodeImageRefs(item.localImagePathsJson).map { it.filePath })
            dao.deletePendingScan(item.id)
            expiredCleaned++
        }

        val items = dao.getPendingScansOnce()
        for (item in items) {
            if (item.status == SyncStatus.SYNCED) {
                ImageCompressor.deletePrivateScanFiles(decodeImageRefs(item.localImagePathsJson).map { it.filePath })
                continue
            }
            if (!item.consentGiven) {
                ImageCompressor.deletePrivateScanFiles(decodeImageRefs(item.localImagePathsJson).map { it.filePath })
                dao.deletePendingScan(item.id)
                continue
            }
            if (isStale(item, nowMillis)) {
                pausedStale++
                continue
            }

            val refs = decodeImageRefs(item.localImagePathsJson)
            val missingFile = refs.isEmpty() || refs.any { !File(it.filePath).exists() }
            if (missingFile) {
                dao.upsertPendingScan(
                    item.copy(
                        status = SyncStatus.SYNC_FAILED,
                        retryCount = item.retryCount + 1,
                        lastError = "Local image file expired or missing."
                    )
                )
                failed++
                continue
            }

            try {
                val payloads = refs.map { ref ->
                    ImagePayloadDto(
                        angle = ref.angle,
                        mimeType = "image/jpeg",
                        dataBase64 = ImageCompressor.fileToBase64(ref.filePath),
                        sizeBytes = ref.sizeBytes
                    )
                }

                if (!item.followUpOfId.isNullOrBlank()) {
                    val fu = api.diagnoseFollowUp(
                        idempotencyKey = item.idempotencyKey,
                        request = FollowUpRequestDto(
                            priorDiagnosisId = item.followUpOfId,
                            images = payloads,
                            farmerReportedSymptoms = item.farmerReportedSymptoms,
                            growthStage = item.growthStage,
                            daysSinceLastScan = item.daysSinceLastScan,
                            treatmentAppliedNote = item.treatmentAppliedNote
                        )
                    )
                    val priorRow = dao.getDiagnosisById(item.followUpOfId)
                    if (priorRow != null) {
                        val existingFu = try {
                            followUpListAdapter.fromJson(priorRow.followUpsJson)?.toMutableList() ?: mutableListOf()
                        } catch (_: Exception) {
                            mutableListOf()
                        }
                        existingFu.add(fu)
                        dao.upsertDiagnosis(
                            priorRow.copy(followUpsJson = followUpListAdapter.toJson(existingFu))
                        )
                    }
                } else {
                    val diag = api.diagnose(
                        idempotencyKey = item.idempotencyKey,
                        request = DiagnoseRequestDto(
                            images = payloads,
                            crop = item.crop,
                            variety = item.variety,
                            varietySource = item.varietySource,
                            district = item.district,
                            growthStage = item.growthStage,
                            farmerReportedSymptoms = item.farmerReportedSymptoms,
                            acres = item.acres
                        )
                    )
                    dao.upsertDiagnosis(
                        CachedDiagnosisEntity(
                            diagnosisId = diag.diagnosisId,
                            createdAtMillis = nowMillis,
                            crop = diag.crop,
                            variety = diag.varietyGuess?.name ?: item.variety,
                            diagnosticStatus = diag.diagnosticStatus,
                            diseaseNameEn = diag.diagnosis?.nameEn ?: diag.diagnosticStatus,
                            diseaseNameKn = diag.diagnosis?.nameKn ?: "",
                            modelConfidence = diag.modelConfidence,
                            calibrationStatus = diag.calibrationStatus,
                            summaryJson = diagnosisAdapter.toJson(diag),
                            syncStatus = SyncStatus.SYNCED
                        )
                    )
                }

                // Immediately delete local photo blobs & update record state
                ImageCompressor.deletePrivateScanFiles(refs.map { it.filePath })
                dao.upsertPendingScan(
                    item.copy(
                        status = SyncStatus.SYNCED,
                        localImagePathsJson = "[]",
                        lastError = null
                    )
                )
                synced++
            } catch (e: Exception) {
                dao.upsertPendingScan(
                    item.copy(
                        status = SyncStatus.SYNC_FAILED,
                        retryCount = item.retryCount + 1,
                        lastError = (e.message ?: "Sync error").take(200)
                    )
                )
                failed++
            }
        }

        return SyncBatchReport(synced, pausedStale, failed, expiredCleaned)
    }
}

data class SyncBatchReport(
    val synced: Int,
    val pausedStale: Int,
    val failed: Int,
    val expiredCleaned: Int
)

class SyncDiagnosesWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        return try {
            val dao = AppDatabase.getInstance(applicationContext).diagnosisDao()
            val api = RetrofitClient.createApiService(AuthTokenProvider())
            val report = SyncQueueGovernance.processPendingQueue(dao, api)
            if (report.failed > 0 && runAttemptCount < 3) {
                Result.retry()
            } else {
                Result.success()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Background sync failed: ${e.message}")
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }

    companion object {
        private const val TAG = "SyncDiagnosesWorker"
        private const val UNIQUE_WORK_NAME = "tree_of_life_sync_diagnoses"

        fun enqueue(context: Context) {
            try {
                val constraints = Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
                val req = OneTimeWorkRequestBuilder<SyncDiagnosesWorker>()
                    .setConstraints(constraints)
                    .build()
                WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                    UNIQUE_WORK_NAME,
                    ExistingWorkPolicy.REPLACE,
                    req
                )
            } catch (_: Exception) {
                // Safe no-op in uninitialized test harnesses
            }
        }
    }
}
