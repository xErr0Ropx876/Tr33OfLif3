package com.example

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.FarmRepository
import com.example.data.notifications.AppReleaseMessagingService
import com.example.data.updates.UpdateAvailabilityStatus
import com.example.ui.components.FloatingAiAssistant
import com.example.ui.components.SharedBottomBar
import com.example.ui.components.SharedTopBar
import com.example.ui.screens.*
import com.example.ui.theme.TreeOfLifeTheme

import com.example.util.configureAppCheck

class MainActivity : ComponentActivity() {

    private lateinit var repository: FarmRepository

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureAppCheck(this, intent)
        repository = FarmRepository(applicationContext)
        enableEdgeToEdge()

        setContent {
            val isKannada by repository.isKannada.collectAsState()
            val isDarkMode by repository.isDarkMode.collectAsState()
            val isExpertMode by repository.isExpertMode.collectAsState()
            val alerts by repository.alerts.collectAsState()
            val unreadAlertsCount = alerts.count { it.isUnread }
            val updateCheckState by repository.updateCheckState.collectAsState()
            val updateBannerDismissed by repository.updateBannerDismissed.collectAsState()

            // Check once at app startup (no background polling) and handle notification deep links
            LaunchedEffect(Unit) {
                repository.checkForAppUpdate(forceRefresh = false)
                repository.refreshAlerts(district = "Haveri", forceRefresh = false)
            }

            val initialRoute = remember {
                when (intent?.getStringExtra(AppReleaseMessagingService.EXTRA_ALERT_ROUTE)) {
                    "market" -> "market"
                    "alerts" -> "alerts"
                    else -> "home"
                }
            }
            var currentScreen by remember { mutableStateOf(initialRoute) }
            val screenHistory = remember { mutableStateListOf(initialRoute) }

            fun navigateTo(route: String) {
                if (currentScreen != route) {
                    screenHistory.add(route)
                    currentScreen = route
                }
            }

            fun navigateBack() {
                if (screenHistory.size > 1) {
                    screenHistory.removeAt(screenHistory.lastIndex)
                    currentScreen = screenHistory.last()
                } else if (currentScreen != "home") {
                    currentScreen = "home"
                    screenHistory.clear()
                    screenHistory.add("home")
                }
            }

            // Android Hardware / Gesture BackHandler
            BackHandler(enabled = currentScreen != "home") {
                navigateBack()
            }

            TreeOfLifeTheme(darkTheme = isDarkMode) {
                Scaffold(
                    modifier = Modifier.fillMaxSize(),
                    topBar = {
                        val isSubScreen = currentScreen in listOf(
                            "variety_select", "analysing", "diagnosis_result", "diagnosis_history",
                            "scenario_compare", "add_activity", "expert", "settings"
                        )
                        SharedTopBar(
                            isKannada = isKannada,
                            isDarkMode = isDarkMode,
                            isExpertMode = isExpertMode,
                            onToggleLanguage = { repository.toggleLanguage() },
                            onToggleDarkMode = { repository.toggleDarkMode() },
                            onToggleRole = {
                                repository.toggleRole()
                                if (!isExpertMode) {
                                    navigateTo("expert")
                                } else {
                                    navigateTo("home")
                                }
                            },
                            onBack = if (isSubScreen) { { navigateBack() } } else null,
                            title = if (isExpertMode) "Krishi Expert" else "Tree of Life",
                            subtitle = if (isKannada) "ಕೃಷಿ ಮಾರ್ಗದರ್ಶಿ" else "Krishi Intelligence"
                        )
                    },
                    bottomBar = {
                        val activeTab = when (currentScreen) {
                            "home" -> "home"
                            "scan", "variety_select", "analysing", "diagnosis_result", "diagnosis_history" -> "scan"
                            "plan", "scenario_compare", "add_activity" -> "plan"
                            "market" -> "market"
                            "alerts" -> "alerts"
                            else -> "home"
                        }
                        SharedBottomBar(
                            currentRoute = activeTab,
                            unreadAlertsCount = unreadAlertsCount,
                            isKannada = isKannada,
                            onNavigate = { route: String ->
                                navigateTo(route)
                            }
                        )
                    }
                ) { innerPadding ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                            .background(MaterialTheme.colorScheme.background)
                    ) {
                        // Screen router
                        when (currentScreen) {
                            "home" -> HomeScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) }
                            )
                            "scan" -> LeafCameraScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "variety_select" -> VarietySelectionScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "analysing" -> AnalysingScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "diagnosis_result" -> DiagnosisResultScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "diagnosis_history" -> DiagnosisHistoryScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "plan" -> FarmPlanScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) }
                            )
                            "scenario_compare" -> ScenarioCompareScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "add_activity" -> AddActivityScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "market" -> MarketScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) }
                            )
                            "alerts" -> AlertsScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) }
                            )
                            "expert" -> ExpertPortalScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            "settings" -> SettingsScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) },
                                onBack = { navigateBack() }
                            )
                            else -> HomeScreen(
                                repository = repository,
                                isKannada = isKannada,
                                onNavigate = { navigateTo(it) }
                            )
                        }

                        // Floating AI Assistant available on all screens
                        FloatingAiAssistant(
                            currentScreen = currentScreen,
                            isKannada = isKannada,
                            onNavigate = { route ->
                                navigateTo(route)
                            }
                        )

                        // Dismissible in-app update notice (never silently downloads or installs)
                        val availableUpdate = updateCheckState
                        if (!updateBannerDismissed &&
                            availableUpdate?.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE &&
                            availableUpdate.latestRelease != null
                        ) {
                            val rel = availableUpdate.latestRelease
                            AlertDialog(
                                onDismissRequest = { repository.dismissUpdateBanner() },
                                title = {
                                    Text(
                                        text = if (isKannada)
                                            "ಹೊಸ ಆವೃತ್ತಿ ಲಭ್ಯವಿದೆ (${rel.tagName})"
                                        else
                                            "Update Available (${rel.tagName})",
                                        fontWeight = FontWeight.Bold
                                    )
                                },
                                text = {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text(
                                            text = if (isKannada)
                                                "ಪ್ರಸ್ತುತ: v${availableUpdate.currentVersionName} (${availableUpdate.currentVersionCode}) → ಹೊಸದು: v${rel.versionName} (${rel.versionCode})"
                                            else
                                                "Installed: v${availableUpdate.currentVersionName} (code ${availableUpdate.currentVersionCode}) → Latest: v${rel.versionName} (code ${rel.versionCode})",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        if (rel.releaseNotes.isNotBlank()) {
                                            Text(
                                                text = rel.releaseNotes.take(400),
                                                fontSize = 12.sp
                                            )
                                        }
                                        Text(
                                            text = if (isKannada)
                                                "GitHub Releases ಪುಟವು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ತೆರೆಯುತ್ತದೆ. APK ಸ್ಥಾಪಿಸಲು Android 'ಅಜ್ಞಾತ ಆ್ಯಪ್‌ಗಳನ್ನು ಸ್ಥಾಪಿಸಿ' ಅನುಮತಿಯನ್ನು ಕೇಳಬಹುದು. ಇದು ಸ್ವಯಂಚಾಲಿತ Play Store ಅಪ್‌ಡೇಟ್ ಅಲ್ಲ."
                                            else
                                                "Opens the official GitHub Releases page in your browser. Android may ask you to allow 'Install unknown apps' from your browser. This is not an automatic Play Store update.",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                },
                                confirmButton = {
                                    Button(
                                        onClick = {
                                            repository.dismissUpdateBanner()
                                            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(rel.releasePageUrl))
                                            runCatching { startActivity(openIntent) }
                                        }
                                    ) {
                                        Text(if (isKannada) "Release ಪುಟ ತೆರೆಯಿರಿ" else "Open Release Page")
                                    }
                                },
                                dismissButton = {
                                    TextButton(onClick = { repository.dismissUpdateBanner() }) {
                                        Text(if (isKannada) "ನಂತರ" else "Later")
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}
