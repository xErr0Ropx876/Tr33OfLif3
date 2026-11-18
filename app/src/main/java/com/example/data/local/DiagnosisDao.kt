package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface DiagnosisDao {
    @Query("SELECT * FROM cached_diagnoses ORDER BY createdAtMillis DESC")
    fun observeHistory(): Flow<List<CachedDiagnosisEntity>>

    @Query("SELECT * FROM cached_diagnoses ORDER BY createdAtMillis DESC")
    suspend fun getHistoryOnce(): List<CachedDiagnosisEntity>

    @Query("SELECT * FROM cached_diagnoses WHERE diagnosisId = :id LIMIT 1")
    suspend fun getDiagnosisById(id: String): CachedDiagnosisEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDiagnosis(entity: CachedDiagnosisEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDiagnoses(entities: List<CachedDiagnosisEntity>)

    @Query("SELECT * FROM pending_scans ORDER BY queuedAtMillis DESC")
    fun observePendingScans(): Flow<List<PendingScanEntity>>

    @Query("SELECT * FROM pending_scans ORDER BY queuedAtMillis ASC")
    suspend fun getPendingScansOnce(): List<PendingScanEntity>

    @Query("SELECT * FROM pending_scans WHERE id = :id LIMIT 1")
    suspend fun getPendingScanById(id: String): PendingScanEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPendingScan(entity: PendingScanEntity)

    @Query("DELETE FROM pending_scans WHERE id = :id")
    suspend fun deletePendingScan(id: String)

    @Query("SELECT * FROM pending_scans WHERE expiresAtMillis <= :nowMillis")
    suspend fun getExpiredPendingScans(nowMillis: Long): List<PendingScanEntity>

    @Query("SELECT COUNT(*) FROM pending_scans WHERE status != 'SYNCED'")
    suspend fun countActivePendingScans(): Int
}
