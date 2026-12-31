package com.example.data.network

import com.example.BuildConfig
import com.example.data.sync.TokenProvider
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.IOException
import java.util.concurrent.TimeUnit

object RetrofitClient {

    val moshi: Moshi by lazy {
        Moshi.Builder()
            .addLast(KotlinJsonAdapterFactory())
            .build()
    }

    fun validateEndpointUrl(rawUrl: String, isDebug: Boolean): String {
        val trimmed = rawUrl.trim()
        require(trimmed.isNotEmpty()) { "API endpoint URL must not be empty" }
        val normalized = if (trimmed.endsWith("/")) trimmed else "$trimmed/"
        if (normalized.startsWith("https://")) {
            return normalized
        }
        val isLocalDebug = normalized.startsWith("http://10.0.2.2") ||
            normalized.startsWith("http://localhost") ||
            normalized.startsWith("http://127.0.0.1") ||
            normalized.startsWith("http://192.168.") ||
            normalized.startsWith("http://10.")
        if (isDebug && isLocalDebug) {
            return normalized
        }
        throw IllegalStateException("Release builds require an HTTPS API_BASE_URL (got $normalized)")
    }
    fun createOkHttpClient(
        tokenProvider: TokenProvider,
        isDebug: Boolean = BuildConfig.DEBUG
    ): OkHttpClient {
        val authInterceptor = Interceptor { chain ->
            val original = chain.request()
            val bearer = runBlocking { tokenProvider.getBearerToken(false) }
            val appCheck = runBlocking { tokenProvider.getAppCheckToken() }

            val builder = original.newBuilder()
                .header("Accept", "application/json")
            if (!bearer.isNullOrBlank()) {
                builder.header("Authorization", "Bearer $bearer")
            } else if (isDebug) {
                // Local Express emulator/dev server only when signed-out during local testing
                builder.header("Authorization", "Bearer demo_dev_token")
            }
            if (!appCheck.isNullOrBlank()) {
                builder.header("X-Firebase-AppCheck", appCheck)
            }
            chain.proceed(builder.build())
        }

        val boundedRetryInterceptor = Interceptor { chain ->
            val request = chain.request()
            var attempt = 0
            var lastException: IOException? = null
            var response: Response? = null

            while (attempt <= 2) {
                if (chain.call().isCanceled()) {
                    throw IOException("Request canceled")
                }
                try {
                    response?.close()
                    response = chain.proceed(request)
                    val code = response.code
                    val shouldRetry = code == 429 || code == 502 || code == 503 || code == 504
                    if (!shouldRetry || attempt == 2) {
                        return@Interceptor response
                    }
                    response.close()
                } catch (e: IOException) {
                    lastException = e
                    if (attempt == 2 || chain.call().isCanceled()) {
                        throw e
                    }
                }
                attempt++
                try {
                    Thread.sleep(300L * attempt)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    throw IOException("Interrupted during retry backoff")
                }
            }
            throw (lastException ?: IOException("Transient network failure"))
        }

        val logger = HttpLoggingInterceptor().apply {
            // Strictly BASIC in debug so base64 images & Authorization headers are never logged
            level = if (isDebug) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
            redactHeader("Authorization")
            redactHeader("X-Firebase-AppCheck")
        }

        return OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .addInterceptor(authInterceptor)
            .addInterceptor(boundedRetryInterceptor)
            .addInterceptor(logger)
            .build()
    }

    fun createApiService(
        tokenProvider: TokenProvider,
        baseUrl: String = BuildConfig.API_BASE_URL,
        isDebug: Boolean = BuildConfig.DEBUG
    ): ApiService {
        val resolvedUrl = if (isDebug && baseUrl.contains("10.0.2.2")) {
            val isEmulator = android.os.Build.FINGERPRINT.startsWith("generic") ||
                android.os.Build.MODEL.contains("google_sdk") ||
                android.os.Build.MODEL.contains("Emulator") ||
                android.os.Build.HARDWARE.contains("goldfish") ||
                android.os.Build.HARDWARE.contains("ranchu")
            if (isEmulator) baseUrl else "http://127.0.0.1:3001/"
        } else {
            baseUrl
        }
        val safeUrl = validateEndpointUrl(resolvedUrl, isDebug)
        val retrofit = Retrofit.Builder()
            .baseUrl(safeUrl)
            .client(createOkHttpClient(tokenProvider, isDebug))
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
        return retrofit.create(ApiService::class.java)
    }
}
