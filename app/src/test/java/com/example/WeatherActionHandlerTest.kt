package com.example

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import com.example.data.AlertCategory
import com.example.data.FarmAlert
import com.example.data.alerts.GeoPoint
import com.example.data.alerts.WeatherActionHandler
import com.example.data.alerts.WeatherLaunchResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33])
class WeatherActionHandlerTest {

    private fun sampleWeatherAlert(
        affectedArea: String? = "Davanagere district (14.46°N, 75.92°E)",
        actionTarget: String? = "14.4644,75.9218"
    ) = FarmAlert(
        id = "weather_rain_davanagere_2027-01-01",
        category = AlertCategory.WEATHER,
        severity = "warning",
        titleEn = "Heavy rainfall forecast",
        titleKn = "ಭಾರಿ ಮಳೆ ಮುನ್ಸೂಚನೆ",
        descriptionEn = "Forecast 25mm",
        descriptionKn = "25 ಮಿ.ಮೀ",
        timestamp = "2026-12-31 10:00",
        actionTextEn = "IMD Radar",
        actionTextKn = "IMD ರೇಡಾರ್",
        isUnread = true,
        source = "Open-Meteo Forecast API",
        sourceType = "weather_api",
        freshness = "live",
        affectedArea = affectedArea,
        actionType = "weather",
        actionTarget = actionTarget
    )

    @Test
    fun parseCoordinates_handlesDegreeAndPlainFormats() {
        assertEquals(GeoPoint(14.46, 75.92), WeatherActionHandler.parseCoordinates("Davanagere district (14.46°N, 75.92°E)"))
        assertEquals(GeoPoint(16.185, 75.696), WeatherActionHandler.parseCoordinates("16.185,75.696"))
        assertNull(WeatherActionHandler.parseCoordinates("No coordinates here"))
        assertNull(WeatherActionHandler.parseCoordinates(null))
    }

    @Test
    fun resolveWeatherDestination_usesAlertAreaAndFallsBackGracefullyWhenMissing() {
        val withCoords = WeatherActionHandler.resolveWeatherDestination(sampleWeatherAlert(), fallbackDistrict = "Haveri")
        assertEquals(WeatherActionHandler.OFFICIAL_IMD_RADAR_URL, withCoords.officialImdUrl)
        assertTrue(withCoords.localMapUrl!!.contains("14.4600,75.9200"))
        assertTrue(withCoords.locationLabel.contains("Davanagere"))
        assertTrue(withCoords.coverageNoteEn.contains("Mangaluru"))

        val noLocation = WeatherActionHandler.resolveWeatherDestination(
            sampleWeatherAlert(affectedArea = null, actionTarget = null),
            fallbackDistrict = null
        )
        assertEquals(WeatherActionHandler.OFFICIAL_IMD_RADAR_URL, noLocation.officialImdUrl)
        assertNull(noLocation.localMapUrl)
        assertEquals("your area", noLocation.locationLabel)
    }

    @Test
    fun launchExternalWeatherUrl_invokesActionViewIntentWhenHandlerExists() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        var launchedIntent: Intent? = null

        val result = WeatherActionHandler.launchExternalWeatherUrl(
            context = context,
            url = "https://www.windy.com/?14.4600,75.9200,9",
            handlerCheck = { true },
            launcher = { launchedIntent = it }
        )

        assertTrue(result is WeatherLaunchResult.Launched)
        assertNotNull(launchedIntent)
        assertEquals(Intent.ACTION_VIEW, launchedIntent?.action)
        assertEquals("https://www.windy.com/?14.4600,75.9200,9", launchedIntent?.data.toString())
    }

    @Test
    fun launchExternalWeatherUrl_handlesNoBrowserAndLaunchFailureHonestly() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        var launchAttempted = false

        val noHandler = WeatherActionHandler.launchExternalWeatherUrl(
            context = context,
            url = WeatherActionHandler.OFFICIAL_IMD_RADAR_URL,
            handlerCheck = { false },
            launcher = { launchAttempted = true }
        )
        assertTrue(noHandler is WeatherLaunchResult.Failed)
        assertEquals(false, launchAttempted)

        val thrown = WeatherActionHandler.launchExternalWeatherUrl(
            context = context,
            url = WeatherActionHandler.OFFICIAL_IMD_RADAR_URL,
            handlerCheck = { true },
            launcher = { throw ActivityNotFoundException("No handler") }
        )
        assertTrue(thrown is WeatherLaunchResult.Failed)

        val insecure = WeatherActionHandler.launchExternalWeatherUrl(
            context = context,
            url = "http://insecure.example/radar",
            handlerCheck = { true },
            launcher = { launchAttempted = true }
        )
        assertTrue(insecure is WeatherLaunchResult.Failed)
        assertEquals(false, launchAttempted)
    }
}
