package com.example.data.alerts

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import com.example.data.FarmAlert
import java.net.URI
import java.util.Locale

data class GeoPoint(val lat: Double, val lng: Double)

data class WeatherDestination(
    val officialImdUrl: String,
    val localMapUrl: String?,
    val locationLabel: String,
    val coordinates: GeoPoint?,
    val coverageNoteEn: String,
    val coverageNoteKn: String
)

sealed class WeatherLaunchResult {
    data class Launched(val url: String) : WeatherLaunchResult()
    data class Failed(val messageEn: String, val messageKn: String) : WeatherLaunchResult()
}

/**
 * Resolves verified official weather/radar destinations and safely launches external HTTPS intents.
 * Verified live endpoints:
 * - Official IMD Doppler Weather Radar portal: https://mausam.imd.gov.in/responsive/radar.php (HTTP 200)
 * - Official IMD main portal: https://mausam.imd.gov.in/ (HTTP 200)
 * - Coordinate-centered weather & radar map (Windy): https://www.windy.com/?<lat>,<lng>,9 (HTTP 200)
 */
object WeatherActionHandler {

    const val OFFICIAL_IMD_RADAR_URL = "https://mausam.imd.gov.in/responsive/radar.php"
    const val OFFICIAL_IMD_HOME_URL = "https://mausam.imd.gov.in/"

    private val coordRegex = Regex("""(-?\d{1,2}\.\d+)\s*°?\s*([NSns])?\s*,\s*(-?\d{1,3}\.\d+)\s*°?\s*([EWew])?""")

    fun parseCoordinates(text: String?): GeoPoint? {
        if (text.isNullOrBlank()) return null
        val match = coordRegex.find(text) ?: return null
        val rawLat = match.groupValues[1].toDoubleOrNull() ?: return null
        val latDir = match.groupValues[2].uppercase(Locale.US)
        val rawLng = match.groupValues[3].toDoubleOrNull() ?: return null
        val lngDir = match.groupValues[4].uppercase(Locale.US)
        val lat = if (latDir == "S") -kotlin.math.abs(rawLat) else rawLat
        val lng = if (lngDir == "W") -kotlin.math.abs(rawLng) else rawLng
        if (lat !in -90.0..90.0 || lng !in -180.0..180.0) return null
        return GeoPoint(lat, lng)
    }

    fun buildWindyRadarUrl(coords: GeoPoint, zoom: Int = 9): String {
        val latStr = String.format(Locale.US, "%.4f", coords.lat)
        val lngStr = String.format(Locale.US, "%.4f", coords.lng)
        return "https://www.windy.com/?$latStr,$lngStr,$zoom"
    }

    fun isValidHttpsWeatherUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return false
        return try {
            val uri = URI(trimmed)
            uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    fun resolveWeatherDestination(alert: FarmAlert, fallbackDistrict: String? = null): WeatherDestination {
        val coords = parseCoordinates(alert.affectedArea) ?: parseCoordinates(alert.actionTarget)
        val areaLabel = alert.affectedArea?.takeIf { it.isNotBlank() }
            ?: fallbackDistrict?.takeIf { it.isNotBlank() }
            ?: "your area"

        val localMapUrl = coords?.let { buildWindyRadarUrl(it) }
            ?: alert.actionTarget?.takeIf { isValidHttpsWeatherUrl(it) }

        val noteEn = "Official IMD radar stations in this region include Mangaluru and Goa; no dedicated station is listed for inland districts such as $areaLabel. Showing official IMD portal and local forecast map when coordinates are available."
        val noteKn = "ಈ ಪ್ರದೇಶದಲ್ಲಿ ಅಧಿಕೃತ IMD ರೇಡಾರ್ ಕೇಂದ್ರಗಳು ಮಂಗಳೂರು ಮತ್ತು ಗೋವಾದಲ್ಲಿವೆ; $areaLabel ನಂತಹ ಒಳನಾಡು ಜಿಲ್ಲೆಗೆ ಪ್ರತ್ಯೇಕ ರೇಡಾರ್ ಕೇಂದ್ರವಿಲ್ಲ. ಅಧಿಕೃತ IMD ಪೋರ್ಟಲ್ ಮತ್ತು ಲಭ್ಯವಿದ್ದರೆ ಸ್ಥಳೀಯ ನಕ್ಷೆಯನ್ನು ತೆರೆಯಲಾಗುತ್ತದೆ."

        return WeatherDestination(
            officialImdUrl = OFFICIAL_IMD_RADAR_URL,
            localMapUrl = localMapUrl,
            locationLabel = areaLabel,
            coordinates = coords,
            coverageNoteEn = noteEn,
            coverageNoteKn = noteKn
        )
    }

    fun buildViewIntent(url: String): Intent {
        return Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    /**
     * Launches an external HTTPS weather/radar page safely.
     * Verifies a handler exists before launching and never reports success if launch fails.
     */
    fun launchExternalWeatherUrl(
        context: Context,
        url: String,
        handlerCheck: (Intent) -> Boolean = { intent ->
            intent.resolveActivity(context.packageManager) != null
        },
        launcher: (Intent) -> Unit = { intent ->
            context.startActivity(intent)
        }
    ): WeatherLaunchResult {
        if (!isValidHttpsWeatherUrl(url)) {
            return WeatherLaunchResult.Failed(
                messageEn = "Weather link is invalid or not HTTPS. Please try again later.",
                messageKn = "ಹವಾಮಾನ ಲಿಂಕ್ ಅಮಾನ್ಯವಾಗಿದೆ ಅಥವಾ ಸುರಕ್ಷಿತ HTTPS ಅಲ್ಲ."
            )
        }

        val intent = buildViewIntent(url)
        val hasHandler = runCatching { handlerCheck(intent) }.getOrDefault(false)
        if (!hasHandler) {
            return WeatherLaunchResult.Failed(
                messageEn = "No browser app is available to open the weather page.",
                messageKn = "ಹವಾಮಾನ ಪುಟ ತೆರೆಯಲು ಯಾವುದೇ ಬ್ರೌಸರ್ ಆ್ಯಪ್ ಲಭ್ಯವಿಲ್ಲ."
            )
        }

        return try {
            launcher(intent)
            WeatherLaunchResult.Launched(url)
        } catch (_: ActivityNotFoundException) {
            WeatherLaunchResult.Failed(
                messageEn = "No browser app found to handle this weather link.",
                messageKn = "ಈ ಹವಾಮಾನ ಲಿಂಕ್ ತೆರೆಯಲು ಬ್ರೌಸರ್ ಆ್ಯಪ್ ಕಂಡುಬಂದಿಲ್ಲ."
            )
        } catch (_: Exception) {
            WeatherLaunchResult.Failed(
                messageEn = "Could not open the weather page on this device.",
                messageKn = "ಈ ಸಾಧನದಲ್ಲಿ ಹವಾಮಾನ ಪುಟ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."
            )
        }
    }
}
