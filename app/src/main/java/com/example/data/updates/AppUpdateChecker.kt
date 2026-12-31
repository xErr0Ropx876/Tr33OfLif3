package com.example.data.updates

import org.json.JSONObject
import java.net.URI

enum class UpdateAvailabilityStatus {
    UPDATE_AVAILABLE,
    UP_TO_DATE,
    UNSUPPORTED_DEVICE,
    UNAVAILABLE
}

data class AppReleaseInfo(
    val tagName: String,
    val versionName: String,
    val versionCode: Int,
    val minSdk: Int = 24,
    val releaseDate: String = "",
    val releaseNotes: String = "",
    val downloadUrl: String,
    val releasePageUrl: String,
    val apkAssetName: String? = null,
    val sha256Checksum: String? = null,
    val source: String = "db"
)

data class UpdateEvaluationResult(
    val status: UpdateAvailabilityStatus,
    val currentVersionCode: Int,
    val currentVersionName: String,
    val latestRelease: AppReleaseInfo? = null,
    val message: String,
    val errorDetail: String? = null
)

object AppUpdateChecker {

    const val GITHUB_RELEASES_API_URL =
        "https://api.github.com/repos/xErr0Ropx876/Tr33OfLif3/releases/latest"

    private val semverRegex = Regex("""^(\d+)\.(\d+)(?:\.(\d+))?""")
    private val versionCodeRegex = Regex("""Version Code:\*?\*?\s*`?(\d+)`?""", RegexOption.IGNORE_CASE)
    private val minSdkRegex = Regex("""minSdk:\*?\*?\s*`?(\d+)`?""", RegexOption.IGNORE_CASE)
    private val sha256Regex = Regex("""APK SHA-256:\*?\*?\s*`?([0-9a-fA-F]{64})`?""", RegexOption.IGNORE_CASE)

    /**
     * Parses GitHub Releases API JSON directly so standalone phones can check for updates
     * 24/7 over HTTPS even when no backend server is running.
     */
    fun parseGitHubReleaseJson(rawJson: String): AppReleaseInfo? {
        return try {
            val obj = JSONObject(rawJson)
            val tag = obj.optString("tag_name", "").trim()
            val versionName = tag.removePrefix("v").removePrefix("V")
            val parsedSemver = parseSemver(versionName) ?: return null
            val body = obj.optString("body", "")

            val versionCode = versionCodeRegex.find(body)?.groupValues?.get(1)?.toIntOrNull()
                ?: (parsedSemver.first * 10000 + parsedSemver.second * 100 + parsedSemver.third)
            val minSdk = minSdkRegex.find(body)?.groupValues?.get(1)?.toIntOrNull() ?: 24
            val sha256 = sha256Regex.find(body)?.groupValues?.get(1)?.lowercase()

            val releasePageUrl = obj.optString("html_url", "").trim()
            var apkAssetName: String? = null
            var downloadUrl = ""

            val assets = obj.optJSONArray("assets")
            if (assets != null) {
                for (i in 0 until assets.length()) {
                    val asset = assets.optJSONObject(i) ?: continue
                    val name = asset.optString("name", "")
                    if (name.endsWith(".apk", ignoreCase = true)) {
                        apkAssetName = name
                        downloadUrl = asset.optString("browser_download_url", "").trim()
                        break
                    }
                }
            }
            if (downloadUrl.isBlank()) downloadUrl = releasePageUrl
            if (!isValidHttpsUrl(downloadUrl, allowLocalDebugHttp = false) ||
                !isValidHttpsUrl(releasePageUrl, allowLocalDebugHttp = false)
            ) {
                return null
            }

            AppReleaseInfo(
                tagName = tag,
                versionName = versionName,
                versionCode = versionCode,
                minSdk = minSdk,
                releaseDate = obj.optString("published_at", ""),
                releaseNotes = body.take(2000),
                downloadUrl = downloadUrl,
                releasePageUrl = releasePageUrl,
                apkAssetName = apkAssetName,
                sha256Checksum = sha256,
                source = "github"
            )
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Checks SHA-256 hex digest when an expected checksum is supplied by release metadata.
     */
    fun matchesSha256(computedHex: String, expectedHex: String?): Boolean {
        val expected = expectedHex?.trim()?.lowercase().orEmpty()
        if (expected.isEmpty()) return true
        return computedHex.trim().lowercase() == expected
    }

    fun parseSemver(raw: String): Triple<Int, Int, Int>? {
        val cleaned = raw.trim().removePrefix("v").removePrefix("V")
        val match = semverRegex.find(cleaned) ?: return null
        val major = match.groupValues[1].toIntOrNull() ?: return null
        val minor = match.groupValues[2].toIntOrNull() ?: return null
        val patch = match.groupValues[3].ifBlank { "0" }.toIntOrNull() ?: return null
        return Triple(major, minor, patch)
    }

    /**
     * Returns -1 if a < b, 0 if a == b, 1 if a > b.
     */
    fun compareSemver(a: String, b: String): Int {
        val pa = parseSemver(a)
        val pb = parseSemver(b)
        if (pa == null || pb == null) {
            return a.trim().compareTo(b.trim())
        }
        if (pa.first != pb.first) return if (pa.first < pb.first) -1 else 1
        if (pa.second != pb.second) return if (pa.second < pb.second) -1 else 1
        if (pa.third != pb.third) return if (pa.third < pb.third) -1 else 1
        return 0
    }

    /**
     * Release builds strictly require HTTPS URLs.
     * In debug builds, localhost/emulator loopback metadata endpoints are allowed.
     */
    fun isValidHttpsUrl(rawUrl: String, allowLocalDebugHttp: Boolean = false): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return false
        return try {
            val uri = URI(trimmed)
            val scheme = uri.scheme?.lowercase() ?: return false
            val host = uri.host?.lowercase() ?: return false
            if (scheme == "https" && host.isNotBlank()) return true
            if (allowLocalDebugHttp && scheme == "http") {
                return host == "10.0.2.2" ||
                    host == "localhost" ||
                    host == "127.0.0.1" ||
                    host.startsWith("192.168.")
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun evaluateUpdateAvailability(
        currentVersionCode: Int,
        currentVersionName: String,
        deviceSdk: Int,
        latestRelease: AppReleaseInfo?
    ): UpdateEvaluationResult {
        if (latestRelease == null) {
            return UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UNAVAILABLE,
                currentVersionCode = currentVersionCode,
                currentVersionName = currentVersionName,
                latestRelease = null,
                message = "Release information is currently unavailable."
            )
        }

        // Download and release page links must ALWAYS be HTTPS (even in debug builds)
        if (!isValidHttpsUrl(latestRelease.downloadUrl, allowLocalDebugHttp = false) ||
            !isValidHttpsUrl(latestRelease.releasePageUrl, allowLocalDebugHttp = false)
        ) {
            return UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UNAVAILABLE,
                currentVersionCode = currentVersionCode,
                currentVersionName = currentVersionName,
                latestRelease = null,
                message = "Release link was rejected because it is not a valid HTTPS URL."
            )
        }

        val isNewer = latestRelease.versionCode > currentVersionCode ||
            (latestRelease.versionCode == currentVersionCode &&
                compareSemver(latestRelease.versionName, currentVersionName) > 0)

        if (!isNewer) {
            return UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UP_TO_DATE,
                currentVersionCode = currentVersionCode,
                currentVersionName = currentVersionName,
                latestRelease = latestRelease,
                message = "You are already on the latest version (v$currentVersionName)."
            )
        }

        if (deviceSdk < latestRelease.minSdk) {
            return UpdateEvaluationResult(
                status = UpdateAvailabilityStatus.UNSUPPORTED_DEVICE,
                currentVersionCode = currentVersionCode,
                currentVersionName = currentVersionName,
                latestRelease = latestRelease,
                message = "Version v${latestRelease.versionName} requires Android API ${latestRelease.minSdk}+ (this device is API $deviceSdk)."
            )
        }

        return UpdateEvaluationResult(
            status = UpdateAvailabilityStatus.UPDATE_AVAILABLE,
            currentVersionCode = currentVersionCode,
            currentVersionName = currentVersionName,
            latestRelease = latestRelease,
            message = "Tree of Life v${latestRelease.versionName} is available on GitHub Releases."
        )
    }
}
