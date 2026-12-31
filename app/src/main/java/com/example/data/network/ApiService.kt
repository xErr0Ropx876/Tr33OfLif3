package com.example.data.network

import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Url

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

    @GET("api/mandi/locations")
    suspend fun getMandiLocations(): MandiLocationsResponseDto

    @GET("api/mandi/nearby")
    suspend fun getNearbyMarkets(
        @Query("lat") lat: Double? = null,
        @Query("lng") lng: Double? = null,
        @Query("district") district: String? = null,
        @Query("taluk") taluk: String? = null,
        @Query("village") village: String? = null,
        @Query("radiusKm") radiusKm: Int = 75,
        @Query("refresh") refresh: Boolean = false
    ): NearbyMarketsResponseDto

    @GET("api/mandi/markets/{marketId}/trends")
    suspend fun getMarketTrends(
        @Path("marketId") marketId: String,
        @Query("days") days: String? = null,
        @Query("startDate") startDate: String? = null,
        @Query("endDate") endDate: String? = null
    ): MarketTrendsResponseDto

    @GET
    suspend fun getLatestAppRelease(
        @Url url: String,
        @Query("currentVersionCode") currentVersionCode: Int,
        @Query("currentVersionName") currentVersionName: String,
        @Query("deviceSdk") deviceSdk: Int,
        @Query("refresh") refresh: Boolean = false
    ): AppReleaseCheckResponseDto

    @POST("api/app-release/notifications/register")
    suspend fun registerNotificationToken(
        @Body request: NotificationRegisterRequestDto
    ): NotificationRegisterResponseDto

    @DELETE("api/app-release/notifications/token")
    suspend fun deleteNotificationToken(
        @Query("token") token: String? = null
    ): NotificationOptOutResponseDto

    @GET("api/alerts")
    suspend fun listAlerts(
        @Query("district") district: String = "Haveri",
        @Query("type") type: String? = null,
        @Query("limit") limit: Int = 50,
        @Query("refresh") refresh: Boolean = false
    ): AlertsListResponseDto

    @POST("api/alerts/refresh")
    suspend fun refreshAlerts(
        @Body request: AlertRefreshRequestDto
    ): AlertsListResponseDto

    @POST("api/alerts/{alertId}/read")
    suspend fun markAlertRead(
        @Path("alertId") alertId: String
    ): AlertReadResponseDto

    @POST("api/alerts/read-all")
    suspend fun markAllAlertsRead(
        @Body request: AlertReadAllRequestDto
    ): AlertReadResponseDto

    @GET("api/alerts/preferences")
    suspend fun getAlertPreferences(
        @Query("district") district: String = "Haveri"
    ): AlertPreferencesDto

    @PUT("api/alerts/preferences")
    suspend fun updateAlertPreferences(
        @Body request: AlertPreferencesDto
    ): AlertPreferencesDto

    @POST("api/alerts/notifications/register")
    suspend fun registerAlertNotificationToken(
        @Body request: AlertTokenRegisterRequestDto
    ): NotificationRegisterResponseDto

    @DELETE("api/alerts/notifications/token")
    suspend fun deleteAlertNotificationToken(
        @Query("token") token: String? = null
    ): NotificationOptOutResponseDto
}
