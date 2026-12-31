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
import com.example.data.updates.ApkUpdateProgress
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
            val apkUpdateProgress by repository.apkUpdateProgress.collectAsState()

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

                        // Dismissible in-app one-tap [Update] dialog (downloads & verifies SHA-256 in-app, opens OS installer)
                        val availableUpdate = updateCheckState
                        if (!updateBannerDismissed &&
                            availableUpdate?.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE &&
                            availableUpdate.latestRelease != null
                        ) {
                            val rel = availableUpdate.latestRelease
                            val prog = apkUpdateProgress
                            val isBusy = prog is ApkUpdateProgress.Downloading || prog is ApkUpdateProgress.Verifying
                            AlertDialog(
                                onDismissRequest = {
                                    if (!isBusy) repository.dismissUpdateBanner()
                                },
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
                                        if (rel.releaseNotes.isNotBlank() && prog is ApkUpdateProgress.Idle) {
                                            Text(
                                                text = rel.releaseNotes.take(300),
                                                fontSize = 12.sp
                                            )
                                        }
                                        when (prog) {
                                            is ApkUpdateProgress.Downloading -> {
                                                Text(
                                                    text = if (isKannada)
                                                        "ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ... ${prog.percent}%"
                                                    else
                                                        "Downloading update... ${prog.percent}%",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                LinearProgressIndicator(
                                                    progress = { prog.percent / 100f },
                                                    modifier = Modifier.fillMaxWidth()
                                                )
                                            }
                                            is ApkUpdateProgress.Verifying -> {
                                                Text(
                                                    text = if (isKannada) "SHA-256 ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ..." else "Verifying APK integrity (SHA-256)...",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                                            }
                                            is ApkUpdateProgress.NeedsInstallPermission -> {
                                                Text(
                                                    text = if (isKannada)
                                                        "ಅಪ್‌ಡೇಟ್ ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ ಮತ್ತು ಪರಿಶೀಲಿಸಲಾಗಿದೆ. ಮುಂದುವರಿಸಲು 'ಅಜ್ಞಾತ ಆ್ಯಪ್‌ಗಳನ್ನು ಸ್ಥಾಪಿಸಿ' ಅನುಮತಿ ನೀಡಿ, ನಂತರ 'ಸ್ಥಾಪಿಸಿ' ಒತ್ತಿರಿ."
                                                    else
                                                        "Update downloaded and verified. Allow 'Install unknown apps' once for Tree of Life, then tap Install.",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            is ApkUpdateProgress.ReadyToInstall -> {
                                                Text(
                                                    text = if (isKannada)
                                                        "ಅಪ್‌ಡೇಟ್ ಸಿದ್ಧವಾಗಿದೆ. Android ಸ್ಥಾಪಕದಲ್ಲಿ 'Install / Update' ಒತ್ತಿರಿ."
                                                    else
                                                        "Verified update ready. Tap Install in the Android system dialog to finish.",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            is ApkUpdateProgress.Error -> {
                                                Text(
                                                    text = if (isKannada) prog.messageKn else prog.messageEn,
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.error
                                                )
                                            }
                                            is ApkUpdateProgress.Idle -> {
                                                Text(
                                                    text = if (isKannada)
                                                        "ನೇರವಾಗಿ ಆ್ಯಪ್‌ನಲ್ಲೇ ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತದೆ (SHA-256 ಪರಿಶೀಲನೆಯೊಂದಿಗೆ). Android ಭದ್ರತಾ ನಿಯಮದಂತೆ ಕೊನೆಯಲ್ಲಿ 'Install' ಒತ್ತಬೇಕು."
                                                    else
                                                        "Downloads directly in-app with SHA-256 verification (no browser redirect). Android requires one confirmation tap on Install.",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                    }
                                },
                                confirmButton = {
                                    when (prog) {
                                        is ApkUpdateProgress.Downloading, is ApkUpdateProgress.Verifying -> {
                                            Button(onClick = {}, enabled = false) {
                                                Text(if (isKannada) "ಡೌನ್‌ಲೋಡ್..." else "Updating...")
                                            }
                                        }
                                        is ApkUpdateProgress.NeedsInstallPermission -> {
                                            Button(onClick = { repository.installDownloadedUpdateOrRequestPermission() }) {
                                                Text(if (isKannada) "ಅನುಮತಿ ನೀಡಿ / ಸ್ಥಾಪಿಸಿ" else "Allow & Install")
                                            }
                                        }
                                        is ApkUpdateProgress.ReadyToInstall -> {
                                            Button(onClick = { repository.installDownloadedUpdateOrRequestPermission() }) {
                                                Text(if (isKannada) "ಈಗ ಸ್ಥಾಪಿಸಿ" else "Install Now")
                                            }
                                        }
                                        else -> {
                                            Button(onClick = { repository.startInAppUpdate(rel) }) {
                                                Text(if (isKannada) "ಅಪ್‌ಡೇಟ್" else "Update")
                                            }
                                        }
                                    }
                                },
                                dismissButton = {
                                    if (!isBusy) {
                                        TextButton(onClick = {
                                            repository.resetApkUpdateProgress()
                                            repository.dismissUpdateBanner()
                                        }) {
                                            Text(if (isKannada) "ನಂತರ" else "Later")
                                        }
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
