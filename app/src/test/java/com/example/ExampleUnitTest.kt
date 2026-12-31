package com.example

import com.example.data.ActivityType
import com.example.data.CropActivity
import com.example.data.FarmRepository
import org.junit.Assert.*
import org.junit.Test

class ExampleUnitTest {
    @Test
    fun repository_initialState_and_toggles() {
        val repo = FarmRepository()

        assertFalse("Initial language should be English", repo.isKannada.value)
        repo.toggleLanguage()
        assertTrue("Language should toggle to Kannada", repo.isKannada.value)

        assertFalse("Initial dark mode should be false", repo.isDarkMode.value)
        repo.toggleDarkMode()
        assertTrue("Dark mode should toggle to true", repo.isDarkMode.value)

        assertFalse("Initial role should be Farmer", repo.isExpertMode.value)
        repo.toggleRole()
        assertTrue("Role should toggle to Expert", repo.isExpertMode.value)
    }

    @Test
    fun repository_addActivity_increasesList() {
        val repo = FarmRepository()
        val initialCount = repo.activities.value.size

        val newActivity = CropActivity(
            id = "test_99",
            nameEn = "Chilli",
            nameKn = "ಮೆಣಸಿನಕಾಯಿ",
            type = ActivityType.CROP,
            varietyEn = "Byadgi",
            varietyKn = "ಬ್ಯಾಡಗಿ",
            area = "1 acre",
            sowMonth = "June",
            harvestMonth = "October",
            statusAlert = "Optimal sowing condition",
            monthlyEstimate = 18000
        )
        repo.addActivity(newActivity)

        assertEquals(initialCount + 1, repo.activities.value.size)
        assertEquals("test_99", repo.activities.value.first().id)
    }

    @Test
    fun repository_startsWithoutSeededAlerts_and_markAllAlertsRead_isSafe() {
        val repo = FarmRepository()
        // Source-backed alerts must start empty rather than shipping seeded fake alerts
        assertTrue("Alerts should start empty until fetched from backend sources", repo.alerts.value.isEmpty())

        repo.markAllAlertsRead()
        assertFalse(repo.alerts.value.any { it.isUnread })
    }
}
