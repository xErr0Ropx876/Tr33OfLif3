package com.example.data.updates

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

sealed class ApkUpdateProgress {
    data object Idle : ApkUpdateProgress()
    data class Downloading(val percent: Int, val bytesRead: Long, val totalBytes: Long) : ApkUpdateProgress()
    data object Verifying : ApkUpdateProgress()
    data class NeedsInstallPermission(val apkFile: File) : ApkUpdateProgress()
    data class ReadyToInstall(val apkFile: File) : ApkUpdateProgress()
    data class Error(val messageEn: String, val messageKn: String) : ApkUpdateProgress()
}

/**
 * Downloads the signed APK over HTTPS inside the app (ONLY after explicit user tap on [Update]),
 * verifies its SHA-256 checksum, and launches Android's native Package Installer sheet via FileProvider.
 * Never attempts silent/background installation (disallowed by Android security outside Play Store / MDM).
 */
object InAppApkUpdater {

    private const val UPDATES_DIR = "apk_updates"

    private val httpClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .build()
    }

    fun fetchLatestReleaseFromGitHub(timeoutSec: Long = 10): AppReleaseInfo? {
        val req = Request.Builder()
            .url(AppUpdateChecker.GITHUB_RELEASES_API_URL)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "TreeOfLife-Android/1.0")
            .build()
        return runCatching {
            val client = httpClient.newBuilder()
                .readTimeout(timeoutSec, TimeUnit.SECONDS)
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                val body = resp.body?.string() ?: return@runCatching null
                AppUpdateChecker.parseGitHubReleaseJson(body)
            }
        }.getOrNull()
    }

    fun cleanupOldApks(context: Context) {
        runCatching {
            val dir = File(context.cacheDir, UPDATES_DIR)
            if (dir.exists()) {
                dir.listFiles()?.forEach { it.delete() }
            }
        }
    }

    fun downloadAndVerifyApk(
        context: Context,
        release: AppReleaseInfo,
        onProgress: (ApkUpdateProgress) -> Unit
    ): ApkUpdateProgress {
        if (!AppUpdateChecker.isValidHttpsUrl(release.downloadUrl, allowLocalDebugHttp = false) ||
            !release.downloadUrl.endsWith(".apk", ignoreCase = true)
        ) {
            val err = ApkUpdateProgress.Error(
                messageEn = "Direct APK asset URL is unavailable or not HTTPS. Please try again later.",
                messageKn = "ನೇರ APK ಡೌನ್‌ಲೋಡ್ ಲಿಂಕ್ ಲಭ್ಯವಿಲ್ಲ ಅಥವಾ ಸುರಕ್ಷಿತ HTTPS ಅಲ್ಲ."
            )
            onProgress(err)
            return err
        }

        val updatesDir = File(context.cacheDir, UPDATES_DIR).apply { mkdirs() }
        cleanupOldApks(context)
        val safeName = (release.apkAssetName ?: "tree-of-life-${release.tagName}.apk")
            .replace(Regex("[^A-Za-z0-9._-]"), "_")
        val destFile = File(updatesDir, safeName)

        return try {
            val req = Request.Builder()
                .url(release.downloadUrl)
                .header("User-Agent", "TreeOfLife-Android/1.0")
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    val err = ApkUpdateProgress.Error(
                        messageEn = "Download failed (HTTP ${resp.code}). Check your internet connection and retry.",
                        messageKn = "ಡೌನ್‌ಲೋಡ್ ವಿಫಲವಾಗಿದೆ (HTTP ${resp.code}). ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ."
                    )
                    onProgress(err)
                    return err
                }
                val body = resp.body ?: throw IllegalStateException("Empty download body")
                val total = body.contentLength()
                var bytesRead = 0L
                val digest = MessageDigest.getInstance("SHA-256")
                var lastPct = -1

                onProgress(ApkUpdateProgress.Downloading(0, 0L, total))
                body.byteStream().use { input ->
                    FileOutputStream(destFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read == -1) break
                            output.write(buf, 0, read)
                            digest.update(buf, 0, read)
                            bytesRead += read
                            if (total > 0) {
                                val pct = ((bytesRead * 100L) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    onProgress(ApkUpdateProgress.Downloading(pct, bytesRead, total))
                                }
                            }
                        }
                        output.flush()
                    }
                }

                if (bytesRead <= 0L) {
                    destFile.delete()
                    val err = ApkUpdateProgress.Error(
                        messageEn = "Downloaded APK file was empty.",
                        messageKn = "ಡೌನ್‌ಲೋಡ್ ಮಾಡಿದ APK ಫೈಲ್ ಖಾಲಿಯಾಗಿದೆ."
                    )
                    onProgress(err)
                    return err
                }

                onProgress(ApkUpdateProgress.Verifying)
                val computedHex = digest.digest().joinToString("") { "%02x".format(it) }
                if (!AppUpdateChecker.matchesSha256(computedHex, release.sha256Checksum)) {
                    destFile.delete()
                    val err = ApkUpdateProgress.Error(
                        messageEn = "APK integrity check failed (SHA-256 mismatch). Download discarded for safety.",
                        messageKn = "APK ಸುರಕ್ಷತಾ ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ (SHA-256 ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ). ಫೈಲ್ ತೆಗೆದುಹಾಕಲಾಗಿದೆ."
                    )
                    onProgress(err)
                    return err
                }

                val next = if (canRequestInstallPackages(context)) {
                    ApkUpdateProgress.ReadyToInstall(destFile)
                } else {
                    ApkUpdateProgress.NeedsInstallPermission(destFile)
                }
                onProgress(next)
                next
            }
        } catch (e: Exception) {
            runCatching { destFile.delete() }
            val err = ApkUpdateProgress.Error(
                messageEn = "Could not download update: ${e.message ?: "network error"}",
                messageKn = "ಅಪ್‌ಡೇಟ್ ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ನೆಟ್‌ವರ್ಕ್ ಪರಿಶೀಲಿಸಿ."
            )
            onProgress(err)
            err
        }
    }

    fun canRequestInstallPackages(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openUnknownSourcesSettings(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return runCatching {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }

    fun launchPackageInstaller(context: Context, apkFile: File): Boolean {
        if (!apkFile.exists() || apkFile.length() <= 0L) return false
        return runCatching {
            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(installIntent)
            true
        }.getOrDefault(false)
    }
}
