package com.example.data.network

import android.util.Log
import com.example.BuildConfig
import com.example.data.sync.TokenProvider
import com.squareup.moshi.JsonDataException
import com.squareup.moshi.JsonEncodingException
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.URI
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLException

object RetrofitClient {

    private const val TAG = "TolNetwork"

    val moshi: Moshi by lazy {
        Moshi.Builder()
            .addLast(KotlinJsonAdapterFactory())
            .build()
    }

    fun isRunningOnEmulator(): Boolean {
        val fp = android.os.Build.FINGERPRINT.orEmpty()
        val model = android.os.Build.MODEL.orEmpty()
        val hw = android.os.Build.HARDWARE.orEmpty()
        val product = android.os.Build.PRODUCT.orEmpty()
        return fp.startsWith("generic") ||
            fp.startsWith("unknown") ||
            model.contains("google_sdk") ||
            model.contains("Emulator") ||
            model.contains("Android SDK built for") ||
            hw.contains("goldfish") ||
            hw.contains("ranchu") ||
            product.contains("sdk_gphone")
    }

    /**
     * Validates an endpoint URL.
     * Release builds strictly require HTTPS.
     * Debug builds allow HTTPS or local development HTTP hosts (10.0.2.2, 127.0.0.1, localhost, RFC1918 LAN IPs).
     */
    fun validateEndpointUrl(rawUrl: String, isDebug: Boolean): String {
        val trimmed = rawUrl.trim()
        require(trimmed.isNotEmpty()) { "API endpoint URL must not be empty" }
        val normalized = if (trimmed.endsWith("/")) trimmed else "$trimmed/"
        val uri = runCatching { URI(normalized) }.getOrNull()
            ?: throw IllegalStateException("Malformed API_BASE_URL: $normalized")
        val scheme = uri.scheme?.lowercase().orEmpty()
        val host = uri.host?.lowercase().orEmpty()
        require(host.isNotEmpty()) { "API_BASE_URL must include a valid host (got $normalized)" }

        if (scheme == "https") {
            return normalized
        }
        val isLocalDebugHost = host == "10.0.2.2" ||
            host == "localhost" ||
            host == "127.0.0.1" ||
            host.startsWith("192.168.") ||
            host.startsWith("10.") ||
            Regex("""^172\.(1[6-9]|2\d|3[01])\.""").containsMatchIn(host)
        if (isDebug && scheme == "http" && isLocalDebugHost) {
            return normalized
        }
        throw IllegalStateException("Release builds require an HTTPS API_BASE_URL (got $normalized)")
    }

    /**
     * Resolves and validates the configured API base URL WITHOUT silently rewriting to 127.0.0.1.
     * - Emulator debug: accepts http://10.0.2.2:3001/ (or any explicit valid debug URL).
     * - Physical device debug: accepts explicit LAN IP (e.g. http://192.168.0.110:3001/) or
     *   explicit adb-reverse loopback (http://127.0.0.1:3001/). Fails clearly if left on 10.0.2.2.
     * - Release: accepts ONLY HTTPS URLs.
     */
    fun resolveEndpointUrl(
        rawUrl: String,
        isDebug: Boolean,
        isEmulatorDevice: Boolean
    ): String {
        val validated = validateEndpointUrl(rawUrl, isDebug)
        if (!isDebug) return validated

        val host = URI(validated).host?.lowercase().orEmpty()
        if (host == "10.0.2.2" && !isEmulatorDevice) {
            throw IllegalStateException(
                "Physical device cannot reach emulator host 10.0.2.2. " +
                    "Rebuild with -PDEBUG_API_BASE_URL=http://<YOUR_PC_LAN_IP>:3001/ " +
                    "or use adb reverse with -PDEBUG_API_BASE_URL=http://127.0.0.1:3001/."
            )
        }
        return validated
    }

    /**
     * Strips query strings/userinfo so diagnostic logs never expose sensitive parameters.
     */
    fun sanitizeUrlForLog(rawUrl: String): String {
        return try {
            val uri = URI(rawUrl.trim())
            val portPart = if (uri.port > 0) ":${uri.port}" else ""
            "${uri.scheme}://${uri.host}$portPart${uri.path}"
        } catch (_: Exception) {
            "<invalid-url>"
        }
    }

    /**
     * Produces accurate, safe error messages distinguishing connection refused, timeout,
     * DNS, TLS/SSL, HTTP errors, and malformed JSON responses. Never leaks raw secrets.
     */
    fun describeNetworkFailure(
        throwable: Throwable,
        configuredBaseUrl: String? = null,
        isDebug: Boolean = BuildConfig.DEBUG
    ): String {
        val sanitizedBase = configuredBaseUrl?.let { sanitizeUrlForLog(it) }
        val suffix = if (isDebug && !sanitizedBase.isNullOrBlank()) " ($sanitizedBase)" else ""
        return when (throwable) {
            is HttpException -> {
                if (isDebug) "Server returned HTTP ${throwable.code()}$suffix."
                else "Service temporarily unavailable (HTTP ${throwable.code()}). Please try again."
            }
            is JsonDataException, is JsonEncodingException -> {
                "Unexpected response format from server."
            }
            is SSLException -> {
                if (isDebug) "TLS/SSL certificate error connecting to server$suffix."
                else "Secure connection failed. Please check your connection and try again."
            }
            is UnknownHostException -> {
                if (isDebug) "Cannot resolve backend host$suffix. Check DNS or internet connection."
                else "Unable to reach server. Check your internet connection."
            }
            is SocketTimeoutException -> {
                if (isDebug) "Connection timed out$suffix. Check that the backend is running and firewall allows port 3001."
                else "Connection timed out. Please try again."
            }
            is ConnectException -> {
                val msg = throwable.message.orEmpty()
                if (isDebug && msg.contains("127.0.0.1")) {
                    "Connection refused at 127.0.0.1:3001. On a physical phone, run 'adb -s <serial> reverse tcp:3001 tcp:3001' or set DEBUG_API_BASE_URL to your PC's LAN IP."
                } else if (isDebug) {
                    "Connection refused$suffix. Ensure the Express backend is running on port 3001."
                } else {
                    "Could not connect to server. Please try again later."
                }
            }
            is IllegalStateException -> {
                if (isDebug) (throwable.message ?: "Invalid API URL configuration.")
                else "App configuration error. Please update to the latest version."
            }
            else -> {
                if (isDebug) (throwable.message ?: "Unable to connect to backend$suffix.")
                else "Unable to load live data. Please try again later."
            }
        }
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
            if (isDebug) {
                // Log sanitized URL path only — never headers, tokens, or request bodies
                Log.d(TAG, "${original.method} ${sanitizeUrlForLog(original.url.toString())}")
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
        isDebug: Boolean = BuildConfig.DEBUG,
        isEmulatorDevice: Boolean = isRunningOnEmulator()
    ): ApiService {
        val safeUrl = resolveEndpointUrl(baseUrl, isDebug, isEmulatorDevice)
        if (isDebug) {
            Log.i(TAG, "Configured API base URL: ${sanitizeUrlForLog(safeUrl)} (emulator=$isEmulatorDevice)")
        }
        val retrofit = Retrofit.Builder()
            .baseUrl(safeUrl)
            .client(createOkHttpClient(tokenProvider, isDebug))
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
        return retrofit.create(ApiService::class.java)
    }
}
