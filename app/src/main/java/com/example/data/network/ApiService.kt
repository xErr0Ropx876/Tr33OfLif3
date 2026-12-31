package com.example.data.network

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST

interface ApiService {
    @POST("api/diagnose")
    suspend fun diagnose(
        @Header("X-Idempotency-Key") idempotencyKey: String,
        @Body request: DiagnoseRequestDto
    ): DiagnosisResponseDto

    @POST("api/diagnose/follow-up")
    suspend fun diagnoseFollowUp(
        @Header("X-Idempotency-Key") idempotencyKey: String,
        @Body request: FollowUpRequestDto
    ): FollowUpResponseDto

    @POST("api/ocr-seed-tag")
    suspend fun ocrSeedTag(
        @Body request: OcrSeedTagRequestDto
    ): OcrSeedTagResponseDto

    @GET("api/diagnoses/history")
    suspend fun getDiagnosisHistory(): DiagnosisHistoryResponseDto

    @GET("api/reference/all")
    suspend fun getReferenceAll(): ReferenceAllResponseDto

    @GET("api/expert/cases")
    suspend fun getExpertCases(): ExpertCasesResponseDto

    @POST("api/expert/submit")
    suspend fun submitExpertCase(
        @Body request: ExpertSubmitRequestDto
    ): ExpertSubmitResponseDto

    @POST("api/expert/verdict")
    suspend fun submitExpertVerdict(
        @Body request: ExpertVerdictRequestDto
    ): ExpertVerdictResponseDto

    @GET("api/mandi/latest")
    suspend fun getMandiLatest(): MandiLatestResponseDto
}
