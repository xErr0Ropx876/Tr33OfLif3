package com.example

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import com.example.data.FarmRepository
import com.example.ui.screens.HomeScreen
import com.example.ui.theme.TreeOfLifeTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], qualifiers = "w960dp-h1200dp")
class HomeDashboardCapsuleUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun narrow_mobile_widths_stack_two_action_capsules_with_retro_diagnosis_window() {
        val repo = FarmRepository()
        var viewportWidth by mutableStateOf(320.dp)

        composeRule.setContent {
            TreeOfLifeTheme(darkTheme = false) {
                Box(modifier = Modifier.requiredWidth(viewportWidth).height(1100.dp)) {
                    HomeScreen(repository = repo, isKannada = false, onNavigate = {})
                }
            }
        }

        listOf(320.dp, 360.dp, 390.dp, 600.dp).forEach { width ->
            viewportWidth = width
            composeRule.waitForIdle()

            val scanBounds = composeRule.onNodeWithTag("home_action_scan_btn")
                .assertIsDisplayed()
                .assertHeightIsAtLeast(96.dp)
                .getBoundsInRoot()

            val planBounds = composeRule.onNodeWithTag("home_action_plan_btn")
                .assertIsDisplayed()
                .assertHeightIsAtLeast(96.dp)
                .getBoundsInRoot()

            assertTrue(
                "At $width, Farm Plan capsule should stack cleanly below Scan Crop capsule",
                planBounds.top >= scanBounds.bottom
            )
            composeRule.onNodeWithText("DIAGNOSIS_LOG.DAT").assertIsDisplayed()
            composeRule.onNodeWithTag("home_settings_btn").assertHeightIsAtLeast(48.dp)
            composeRule.onNodeWithTag("home_diagnosis_primary_btn").assertHeightIsAtLeast(48.dp)
            composeRule.onNodeWithTag("home_diagnosis_history_btn").assertHeightIsAtLeast(48.dp)
        }
    }

    @Test
    fun wide_720dp_and_tablet_widths_pair_two_capsules_side_by_side_with_min_300dp_each() {
        val repo = FarmRepository()
        var viewportWidth by mutableStateOf(720.dp)

        composeRule.setContent {
            TreeOfLifeTheme(darkTheme = false) {
                Box(modifier = Modifier.requiredWidth(viewportWidth).height(1100.dp)) {
                    HomeScreen(repository = repo, isKannada = false, onNavigate = {})
                }
            }
        }

        listOf(720.dp, 900.dp).forEach { width ->
            viewportWidth = width
            composeRule.waitForIdle()

            val scanBounds = composeRule.onNodeWithTag("home_action_scan_btn")
                .assertIsDisplayed()
                .assertHeightIsAtLeast(96.dp)
                .getBoundsInRoot()
            val planBounds = composeRule.onNodeWithTag("home_action_plan_btn")
                .assertIsDisplayed()
                .assertHeightIsAtLeast(96.dp)
                .getBoundsInRoot()

            val scanWidth = scanBounds.right - scanBounds.left
            val planWidth = planBounds.right - planBounds.left

            assertTrue("At $width, scan capsule should sit left of plan capsule", scanBounds.right <= planBounds.left)
            assertTrue("At $width, scan capsule width ($scanWidth) >= 300dp", scanWidth >= 300.dp)
            assertTrue("At $width, plan capsule width ($planWidth) >= 300dp", planWidth >= 300.dp)
        }
    }

    @Test
    fun kannada_dark_mode_and_large_font_scale_320dp_renders_without_clipping_or_hardcoded_values() {
        val repo = FarmRepository()
        composeRule.setContent {
            val baseDensity = LocalDensity.current
            CompositionLocalProvider(
                LocalDensity provides Density(baseDensity.density, fontScale = 1.5f)
            ) {
                TreeOfLifeTheme(darkTheme = true) {
                    Box(modifier = Modifier.requiredWidth(320.dp).height(1100.dp)) {
                        HomeScreen(repository = repo, isKannada = true, onNavigate = {})
                    }
                }
            }
        }
        composeRule.waitForIdle()

        composeRule.onNodeWithText("ಬೆಳೆ ಎಲೆ ಸ್ಕ್ಯಾನ್").assertIsDisplayed()
        composeRule.onNodeWithText("12-ತಿಂಗಳ ಕೃಷಿ ಯೋಜನೆ").assertIsDisplayed()
        composeRule.onNodeWithText("ನಮಸ್ಕಾರ, ರಮೇಶ್ ಗೌಡ").assertIsDisplayed()
        composeRule.onNodeWithText("DIAGNOSIS_LOG.DAT").assertIsDisplayed()

        composeRule.onNodeWithTag("home_action_scan_btn").assertHeightIsAtLeast(96.dp)
        composeRule.onNodeWithTag("home_action_plan_btn").assertHeightIsAtLeast(96.dp)
        composeRule.onNodeWithTag("home_settings_btn").assertHeightIsAtLeast(48.dp)

        assertEquals(0, composeRule.onAllNodesWithText("2025-26", substring = true).fetchSemanticsNodes().size)
    }
}
