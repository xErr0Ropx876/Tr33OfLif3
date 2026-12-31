package com.example

import com.example.data.updates.AppReleaseInfo
import com.example.data.updates.AppUpdateChecker
import com.example.data.updates.UpdateAvailabilityStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdateCheckerTest {

    private fun sampleRelease(
        versionCode: Int = 12,
        versionName: String = "1.2.0",
        minSdk: Int = 24,
        downloadUrl: String = "https://github.com/xErr0Ropx876/Tr33OfLif3/releases/download/v1.2.0/app-release.apk",
        releasePageUrl: String = "https://github.com/xErr0Ropx876/Tr33OfLif3/releases/tag/v1.2.0"
    ) = AppReleaseInfo(
        tagName = "v$versionName",
        versionName = versionName,
        versionCode = versionCode,
        minSdk = minSdk,
        releaseDate = "2026-12-31T10:00:00Z",
        releaseNotes = "Bug fixes and nearby APMC discovery.",
        downloadUrl = downloadUrl,
        releasePageUrl = releasePageUrl
    )

    @Test
    fun parseAndCompareSemver_worksAccurately() {
        assertEquals(Triple(1, 2, 0), AppUpdateChecker.parseSemver("v1.2.0"))
        assertEquals(Triple(2, 0, 0), AppUpdateChecker.parseSemver("2.0"))
        assertEquals(-1, AppUpdateChecker.compareSemver("1.0.0", "1.0.1"))
        assertEquals(1, AppUpdateChecker.compareSemver("1.10.0", "1.2.5"))
        assertEquals(0, AppUpdateChecker.compareSemver("v1.2.0", "1.2.0"))
    }

    @Test
    fun isValidHttpsUrl_enforcesHttpsInReleaseAndAllowsLoopbackOnlyInDebug() {
        assertTrue(AppUpdateChecker.isValidHttpsUrl("https://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest"))
        assertFalse(AppUpdateChecker.isValidHttpsUrl("http://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest"))
        assertFalse(AppUpdateChecker.isValidHttpsUrl("http://10.0.2.2:3001/api/app-release/latest", allowLocalDebugHttp = false))
        assertTrue(AppUpdateChecker.isValidHttpsUrl("http://10.0.2.2:3001/api/app-release/latest", allowLocalDebugHttp = true))
        assertFalse(AppUpdateChecker.isValidHttpsUrl("javascript:alert(1)", allowLocalDebugHttp = true))
    }

    @Test
    fun evaluateUpdateAvailability_coversAllStates() {
        val available = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 1,
            currentVersionName = "1.0.0",
            deviceSdk = 34,
            latestRelease = sampleRelease()
        )
        assertEquals(UpdateAvailabilityStatus.UPDATE_AVAILABLE, available.status)

        val upToDate = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 12,
            currentVersionName = "1.2.0",
            deviceSdk = 34,
            latestRelease = sampleRelease()
        )
        assertEquals(UpdateAvailabilityStatus.UP_TO_DATE, upToDate.status)

        val newerBySemver = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 12,
            currentVersionName = "1.1.9",
            deviceSdk = 34,
            latestRelease = sampleRelease(versionCode = 12, versionName = "1.2.0")
        )
        assertEquals(UpdateAvailabilityStatus.UPDATE_AVAILABLE, newerBySemver.status)

        val unsupported = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 1,
            currentVersionName = "1.0.0",
            deviceSdk = 23,
            latestRelease = sampleRelease(minSdk = 24)
        )
        assertEquals(UpdateAvailabilityStatus.UNSUPPORTED_DEVICE, unsupported.status)

        val unavailable = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 1,
            currentVersionName = "1.0.0",
            deviceSdk = 34,
            latestRelease = null
        )
        assertEquals(UpdateAvailabilityStatus.UNAVAILABLE, unavailable.status)

        val insecureLink = AppUpdateChecker.evaluateUpdateAvailability(
            currentVersionCode = 1,
            currentVersionName = "1.0.0",
            deviceSdk = 34,
            latestRelease = sampleRelease(downloadUrl = "http://insecure.example/app.apk")
        )
        assertEquals(UpdateAvailabilityStatus.UNAVAILABLE, insecureLink.status)
    }
}
